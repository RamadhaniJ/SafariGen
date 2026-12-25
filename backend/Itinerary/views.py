from django.shortcuts import render, get_object_or_404
from django.db.models import Prefetch, Q
from Itinerary.Serializer import (  BulkItineraryCreateSerializer,
                                  MainItineraryPreviewSerializer,
                                  PricingSnapshotSerializer,
                                  ClientContainerSerializer
                                )
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.views import APIView
from rest_framework.exceptions import NotFound, PermissionDenied

 
from Users.authentication import CustomJwtCookiesAuth
from Users.view_auth import IsStaffOrManager, IsManager
from Users.models import Company
from Clients.models import ClientRequestInformation
from Itinerary.models import MainDayByDayItinerary , ItineraryPricingSnapshot, ItineraryVersion
from Itinerary.pdf_cache import schedule_warm
from Itinerary import content_edits
from Itinerary.quote_terms import build_quote_terms
from Configuration.models import HeroSectionImages
from Communication.models import CommunicationLog
from ActivityLog.models import ActivitiesLogs
import random

# Create your views here.

class BulkCreateDayByDayItineraryView(generics.CreateAPIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]
    serializer_class = BulkItineraryCreateSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, context={"request":request})
        serializer.is_valid(raise_exception = True)
        result = serializer.save()
        return Response(
            {
                "message": result["message"],
                "version_id": result["version_id"],
                "version_number": result["version_number"],
                "client_id": result["client_id"],
                "grand_total": result["grand_total"],
                "price_per_person": result["price_per_person"],
                },
            status=status.HTTP_201_CREATED
        )






class DeleteSpecificItineraryVersionView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def delete(self, request, version_id):
        user = request.user
        version = get_object_or_404(ItineraryVersion, id = version_id) 

        is_owner = version.client_request.client_requested.company.owner == user
        is_member = user.companies.filter(id = version.client_request.client_requested.company.id).exists()
        if not (is_owner or is_member):
                    raise PermissionDenied(
                        {"detail": "You don't have access to delete this Itinerary."}
                    )
 

        if version.is_current:
            return Response(
                {"detail":"Cannot delete current version. Please create a new version first"},
                status=status.HTTP_400_BAD_REQUEST
            )

        else:

            client = version.client_request.client_requested
            version_num = version.version_number
            tour_title = version.snapshot_tour_title or "Unknown Tour"

            ActivitiesLogs.objects.create(
                    client = client,
                    client_request = version.client_request,
                    actor=user,
                    itinerary_version= version,
                    action="DELETED",
                    changes={
                        "tour_title": tour_title,
                        "version_number": version_num,

                    },
                    module="ITINERARY",
                    description=(
                       f"{user.full_name or user.email} deleted itinerary version {version_num} "
                      f"for client {client.first_name} {client.last_name}. "
                      f"(Client originally created by {client.creator_label})"
            )
                )

            version_id = version.id
            version.delete()
            
                

            return Response(
                {
                    "message":"Version Deleted successfully",
                    "version_id":str(version_id)
                 },
                 status=status.HTTP_200_OK
            )






#=================================================
# List itinerary data with version ?
#____________________LIST & VERSIONING________________
#======================================================

class ListItineraryWithVersionView(generics.ListAPIView):
        authentication_classes = [CustomJwtCookiesAuth]
        permission_classes = [IsAuthenticated, IsStaffOrManager]
        serializer_class = ClientContainerSerializer
    
        def get_queryset(self):
            user = self.request.user
            current_user_companies = user.companies.values_list('id', flat=True)
            
            queryset = ClientRequestInformation.objects.filter(
                client_requested__company_id__in=current_user_companies
            ).select_related(
                'client_requested',
                'start_destination',
                'end_destination'
            ).prefetch_related(
                Prefetch(
                    'itinerary_versions',
                    queryset=ItineraryVersion.objects.select_related(
                        'version_pricing_snapshot',
                        'client_request__client_requested'
                    ).prefetch_related(
                        'communication_logs', 'guest_opens'
                    ).order_by('-version_number')
                )
            ).order_by('-created_at')
            
            # Search filter
            search_query = self.request.query_params.get('search', None)
            if search_query:
                queryset = queryset.filter(
                    Q(client_requested__first_name__icontains=search_query) |
                    Q(client_requested__last_name__icontains=search_query) |
                    Q(tour_code__icontains=search_query) |
                    Q(tour_title__icontains=search_query)
                )
            
            return queryset


# List itinerary data with version to Staff?

  








#====================================================
#--------------------MAIN PREVIEW ---------------------======
#====================================================
class PreviewClientSafariItineraryView(APIView):

    permission_classes = [AllowAny]  

    def get(self, request, client_id, version_id):
        try:
            version = ItineraryVersion.objects.select_related(
                "client_request__client_requested",
                "client_request__client_requested__created_by",
                "client_request__start_destination",
                "client_request__end_destination",
                "version_pricing_snapshot"  
            ).prefetch_related(
                "client_request__travellers",
                "client_request__room_selected",

                "version_daybyday__destination__destination_images",
                "version_daybyday__destination__destination_desc",

                "version_daybyday__accommodation__accommodation_images",
                "version_daybyday__accommodation__accommodation_desc",

                "version_daybyday__day_activities",
                "version_daybyday__day_optionals_meal",
                "version_daybyday__selected_rooms__room_type"
            ).get(
                client_request_id=client_id,
                id=version_id
            )

        except ItineraryVersion.DoesNotExist:
            return Response(
                {"detail": "Itinerary Version Not Found for this client"}, 
                status=status.HTTP_404_NOT_FOUND
            )

        # Pre-build the PDF while the guest reads the page, so "Download quote"
        # is instant. Skipped for the PDF renderer's own visit to this page.
        if "HeadlessChrome" not in request.META.get("HTTP_USER_AGENT", ""):
            schedule_warm(version.id)

        context = {
            "request": request,
            "used_dest_imgs_ids": set(),
            "used_acc_imgs_ids": set(),
            "used_acc_desc_ids": set(),
            "used_dest_desc_ids": set(),
        }

        serializer = MainItineraryPreviewSerializer(
            version,  
            context=context
        )

        # Cover photo chosen in Preview & Edit, else one matching the title, else random.
        selected_hero_image = content_edits.cover_photo_url(version, request)
        if not selected_hero_image:   # else the company's Content Library cover of the trip's first destination
            from Itinerary.content_library import library_cover_url
            selected_hero_image = library_cover_url(version, request)
        tour_title_lower = (version.client_request.tour_title or "").lower()

        hero_images = HeroSectionImages.objects.only("image", "image_tag")

        for hero_obj in ([] if selected_hero_image else hero_images):
            if hero_obj.image_tag and hero_obj.image_tag.lower() in tour_title_lower:
                selected_hero_image = request.build_absolute_uri(hero_obj.image.url)
                break

        if not selected_hero_image and hero_images.exists():
            random_hero = random.choice(list(hero_images))
            selected_hero_image = request.build_absolute_uri(random_hero.image.url)

        return Response(
            {
                "hero_image": selected_hero_image,
                "itinerary": serializer.data,
                "version_info": {
                    "version_number": version.version_number,
                    "status": version.status,
                    "is_current": version.is_current,
                }
            },
            status=status.HTTP_200_OK
        )










#=================== 3.a.=========================
#----------------PRICING-------------------------
#=================================================

class PricingBreakdownToStaffView(generics.RetrieveAPIView):
    # authentication_classes = [CustomJwtCookiesAuth]
    # permission_classes = [IsAuthenticated ,IsStaff ]
    serializer_class = PricingSnapshotSerializer

    def get_object(self):
        client_id = self.kwargs.get("client_id")
        version_id = self.kwargs.get("version_id")

        try:
           snapshot = ItineraryPricingSnapshot.objects.select_related(
               "version__client_request", "generated_by"
               ).prefetch_related(
                   "breakdown_items"
               ).get(
                   version__client_request_id=client_id,
                   version_id = version_id
                   )
        except ItineraryPricingSnapshot.DoesNotExist:
             raise NotFound(detail="Pricing snapshot not found for this client request.")
        except ValueError:
            raise NotFound(detail="Invalid client Request ID format.")
        return snapshot


# ---------------------------------------------------------------------------
# Style design page (manager): one real quote of the company, so the page can
# show each guest-page style with that quote's own photos and days.
# ---------------------------------------------------------------------------
class CompanyStyleSampleView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request, company_id):
        company = Company.objects.filter(id=company_id, owner=request.user).first()
        if company is None:
            raise NotFound("Company not found.")
        version = (
            ItineraryVersion.objects.filter(
                is_current=True,
                client_request__client_requested__company=company,
                version_daybyday__isnull=False,
            )
            .select_related("client_request")
            .order_by("-client_request__created_at", "-version_number")
            .first()
        )
        if version is None:
            return Response({"sample": None})
        return Response({
            "sample": {
                "client_id": str(version.client_request_id),
                "version_id": str(version.id),
                "tour_title": version.client_request.tour_title,
            }
        })


# ---------------------------------------------------------------------------
# Preview & Edit (quote builder step 3): read and save this quote's own texts and
# photos. See Itinerary/content_edits.py.
# ---------------------------------------------------------------------------
class QuoteContentEditView(APIView):
    authentication_classes = [CustomJwtCookiesAuth]
    permission_classes = [IsAuthenticated, IsStaffOrManager]

    def _version(self, request, version_id):
        version = (
            ItineraryVersion.objects.select_related("client_request__client_requested")
            .filter(id=version_id).first()
        )
        company_id = version and version.client_request.client_requested.company_id
        if version is None or not request.user.companies.filter(id=company_id).exists():
            raise NotFound("Quote not found.")
        return version

    def _payload(self, request, version):
        days = []
        for day in version.version_daybyday.select_related("destination", "accommodation").order_by("day_number"):
            edit = content_edits.day_edit(version, day)
            days.append({
                "day_number": day.day_number,
                "nights": day.nights_number,
                "destination": day.destination.name if day.destination else None,
                "accommodation": day.accommodation.name if day.accommodation else None,
                "edit": {k: edit.get(k) or ([] if k.endswith("photos") else "")
                         for k in ("story", "photos", "lodge_text", "lodge_photos")},
                **content_edits.day_library(day, request, version.client_request.client_requested.company),
            })
        cover = (version.content_edits or {}).get("cover") or {}
        return {
            "version_id": str(version.id),
            "client_id": str(version.client_request_id),
            "tour_title": version.snapshot_tour_title or version.client_request.tour_title,
            "cover": {"intro": cover.get("intro") or "", "photo": cover.get("photo") or ""},
            "cover_photo_options": content_edits.cover_library(version, request),
            "days": days,
            # Included / not included before this quote's own changes, plus the changes
            "terms": {
                **{k: v for k, v in build_quote_terms(version, apply_quote_edits=False).items()
                   if k in ("included", "excluded")},
                "edit": content_edits.terms_edit(version),
            },
            # T&C documents: always-add ones are on every quote; others can be ticked for this one
            "terms_documents": self._terms_documents(request, version),
        }

    def _terms_documents(self, request, version):
        from Itinerary.models import TermsDocument
        from Itinerary.terms_documents import doc_json, picked_ids
        company = version.client_request.client_requested.company
        picked = set(picked_ids(version))
        docs = TermsDocument.objects.filter(company=company).order_by("-always_add", "title") if company else []
        return [doc_json(d, request, picked=d.always_add or d.id in picked) for d in docs]

    def get(self, request, version_id):
        version = self._version(request, version_id)
        return Response(self._payload(request, version))

    def put(self, request, version_id):
        version = self._version(request, version_id)
        cleaned = content_edits.clean_edits(version, request.data)
        title = request.data.get("tour_title")
        if title is not None:
            title = str(title).strip()
            if not title or len(title) > 255:
                return Response({"tour_title": ["Give the tour a title (up to 255 characters)."]},
                                status=status.HTTP_400_BAD_REQUEST)
            version.snapshot_tour_title = title
            req = version.client_request
            if version.is_current and req.tour_title != title:
                req.tour_title = title
                req.save()
        version.content_edits = cleaned
        version.save()  # updated_at changes, so the saved PDF is rebuilt
        schedule_warm(version.id)
        return Response(self._payload(request, version))
