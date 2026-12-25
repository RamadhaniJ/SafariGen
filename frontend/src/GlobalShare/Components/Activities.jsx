import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import api from "../../Apis/api";
import { toast } from "react-toastify";
import {
  Search, X, Plus, Trash2, MapPin, Bus, ChevronDown,
  Check, Sparkles, Pencil, XCircle, PlusCircle, Building2, Mountain, Loader2
} from "lucide-react";

export default function ActivitiesComponentGlobal({
  isOpen,
  onClose,
  dayIndex = 1,
  dayId,                              
  initialActivities = [],
  onSaveActivities,
}) {
  if (!isOpen) return null;

  // --- STATE ---
  const [activityTypeQuery, setActivityTypeQuery] = useState("");
  const [selectedActivityType, setSelectedActivityType] = useState(null);
  const [activityTypesData, setActivityTypesData] = useState([]);
  const [isTypesLoading, setIsTypesLoading] = useState(false);
  const [isTypesDropdownOpen, setIsTypesDropdownOpen] = useState(false);

  const [showFromViaTo, setShowFromViaTo] = useState(false);

  const [mainLocationQuery, setMainLocationQuery] = useState("");
  const [selectedMainLocation, setSelectedMainLocation] = useState(null);
  const [startLocQuery, setStartLocQuery] = useState("");
  const [selectedStartLoc, setSelectedStartLoc] = useState(null);
  const [viaLocQuery, setViaLocQuery] = useState("");
  const [selectedViaLoc, setSelectedViaLoc] = useState(null);
  const [endLocQuery, setEndLocQuery] = useState("");
  const [selectedEndLoc, setSelectedEndLoc] = useState(null);

  const [locationResults, setLocationResults] = useState([]);
  const [isLocLoading, setIsLocLoading] = useState(false);
  const [activeLocField, setActiveLocField] = useState(null);

  const [includeTransitFee, setIncludeTransitFee] = useState(false);
  const [transitFee, setTransitFee] = useState("");
  const [transitFeePer, setTransitFeePer] = useState("Pax");

  const [isOptional, setIsOptional] = useState(false);
  const [optionalPrice, setOptionalPrice] = useState("");
  const [pricePer, setPricePer] = useState("PerPersonal");
  const [moment, setMoment] = useState("1_MORNING");

  const [stagedActivities, setStagedActivities] = useState(initialActivities || []);
  const [editingTempId, setEditingTempId] = useState(null); // NEW: which activity we're editing

  const STORAGE_KEY = `activities_draft_${dayId || `day_${dayIndex}`}`;
  const locationSearchTimeoutRef = useRef(null);
  const hydratedRef = useRef(false); // prevents re-hydration on every render

  // ==========================================
  // 1. HYDRATE ON OPEN (fixed)
  // ==========================================
  useEffect(() => {
    if (!isOpen) {
      hydratedRef.current = false;
      return;
    }
    if (hydratedRef.current) return;
    hydratedRef.current = true;

    // 1. Prefer draft (unsaved work) — read FIRST, don't remove
    const savedDraft = localStorage.getItem(STORAGE_KEY);
    if (savedDraft) {
      try {
        const parsed = JSON.parse(savedDraft);
        if (Array.isArray(parsed)) {
          setStagedActivities(parsed);
          return;
        }
      } catch (e) {
        console.error("Invalid draft, discarding", e);
        localStorage.removeItem(STORAGE_KEY);
      }
    }

    // 2. Fallback to what the parent already has
    setStagedActivities(initialActivities || []);
  }, [isOpen, STORAGE_KEY, initialActivities]);

  const updateLocalStorage = (newList) => {
    setStagedActivities(newList);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newList));
  };

  // ==========================================
  // 2. SEARCH APIS (unchanged)
  // ==========================================
  const searchActivityTypes = useCallback(async (query) => {
    if (!query.trim()) {
      setActivityTypesData([]);
      setIsTypesDropdownOpen(false);
      return;
    }
    setIsTypesLoading(true);
    try {
      const resp = await api.get("activities/live/search/activity/types/", {
        params: { search: query.trim() },
      });
      setActivityTypesData(resp.data || []);
      setIsTypesDropdownOpen(true);
      setTypesSearchedFor(query.trim());
    } catch (error) {
          const errorMsg = error.response?.data;
          if (errorMsg?.detail){
            toast.error(errorMsg?.detail)
          }else if (errorMsg && typeof errorMsg === "object"){
            Object.entries(errorMsg).forEach(([val, msg])=>{
              const text = Array.isArray(msg) ? msg.join(", ") : String(msg);
              toast.error(`${val} : ${text}`);
            })
          }else{
            toast.error("Failed to search activity types");
          }
    } finally {
      setIsTypesLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (activityTypeQuery.trim() && !selectedActivityType) {
        searchActivityTypes(activityTypeQuery);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [activityTypeQuery, selectedActivityType, searchActivityTypes]);

  const searchLocations = useCallback(async (query, fieldName) => {
    if (!query.trim()) {
      setLocationResults([]);
      setActiveLocField(null);
      return;
    }
    setIsLocLoading(true);
    setActiveLocField(fieldName);
    try {
      const resp = await api.get("activities/live/search/activity/location/", {
        params: { search: query.trim() },
      });
      setLocationResults(resp.data || []);
    } catch (error) {
          const errorMsg = error.response?.data;
          if (errorMsg?.detail){
            toast.error(errorMsg?.detail)
          }else if (errorMsg && typeof errorMsg === "object"){
            Object.entries(errorMsg).forEach(([val, msg])=>{
              const text = Array.isArray(msg) ? msg.join(", ") : String(msg);
              toast.error(`${val} : ${text}`);
            })
          }else{
             toast.error("Failed to search location");
          }
    } finally {
      setIsLocLoading(false);
    }
  }, []);

  const handleLocationInputChange = (value, fieldName) => {
    if (fieldName === "main") { setMainLocationQuery(value); setSelectedMainLocation(null); }
    if (fieldName === "start") { setStartLocQuery(value); setSelectedStartLoc(null); }
    if (fieldName === "via") { setViaLocQuery(value); setSelectedViaLoc(null); }
    if (fieldName === "end") { setEndLocQuery(value); setSelectedEndLoc(null); }

    if (locationSearchTimeoutRef.current) clearTimeout(locationSearchTimeoutRef.current);
    locationSearchTimeoutRef.current = setTimeout(() => {
      searchLocations(value, fieldName);
    }, 300);
  };

  // ==========================================
  // 3. SELECTION HANDLERS
  // ==========================================
  // ==========================================
  // CUSTOM ACTIVITIES AND PLACES (Activities/custom.py): made for the company when not on the list
  // ==========================================
  const [typesSearchedFor, setTypesSearchedFor] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const showError = (error, fallback) => {
    const data = error.response?.data;
    const first = data?.detail || (data && typeof data === "object" ? Object.values(data).flat()[0] : null);
    toast.error(first ? String(first) : fallback);
  };

  const createActivityType = async (involveTransport) => {
    const title = activityTypeQuery.trim();
    if (title.length < 2 || isCreating) return;
    setIsCreating(true);
    try {
      const resp = await api.post("activities/custom/activity-type/", { title, involve_transport: involveTransport });
      handleSelectType(resp.data);
      toast.success(resp.status === 201 ? `"${resp.data.title}" added to your company's activities.` : `"${resp.data.title}" was already on the list.`);
    } catch (error) {
      showError(error, "Couldn't create the activity.");
    } finally {
      setIsCreating(false);
    }
  };

  // A destination or lodge from the place search (no id yet), or a new name: becomes a place first
  const pickPlace = async (locItem, fieldName) => {
    if (locItem.id) return handleSelectLocation(locItem, fieldName);
    setIsCreating(true);
    try {
      const resp = await api.post("activities/custom/place/", { location_name: locItem.location_name });
      handleSelectLocation(resp.data, fieldName);
    } catch (error) {
      showError(error, "Couldn't add the place.");
    } finally {
      setIsCreating(false);
    }
  };

  const placeQueryOf = (fieldName) =>
    ({ main: mainLocationQuery, start: startLocQuery, via: viaLocQuery, end: endLocQuery })[fieldName] || "";

  const PLACE_ICONS = { destination: Mountain, lodge: Building2, place: MapPin };
  const PLACE_KIND = { destination: "Destination", lodge: "Lodge", place: "Place" };

  const placeList = (fieldName, maxH = "max-h-56") => {
    if (activeLocField !== fieldName || isLocLoading) return null;
    const typed = placeQueryOf(fieldName).trim();
    const exact = locationResults.some((l) => l.location_name.toLowerCase() === typed.toLowerCase());
    if (!locationResults.length && typed.length < 2) return null;
    return (
      <div className={`absolute z-20 left-0 right-0 mt-1.5 bg-white border border-[#DDE2CC] shadow-lg ${maxH} overflow-y-auto divide-y divide-[#DDE2CC]/60`}>
        {locationResults.map((loc) => {
          const Icon = PLACE_ICONS[loc.kind] || MapPin;
          return (
            <div key={`${loc.kind}-${loc.id ?? loc.location_name}`} onClick={() => pickPlace(loc, fieldName)}
              className="p-2.5 text-sm hover:bg-[#E5EBCF] cursor-pointer flex items-center gap-2.5">
              <Icon className="w-4 h-4 shrink-0 text-[#5E6352]" />
              <span className="min-w-0">
                <span className="block truncate">{loc.location_name}</span>
                {loc.kind && loc.kind !== "place" && (
                  <span className="block text-[11px] text-[#5E6352]">{PLACE_KIND[loc.kind]}{loc.detail ? ` · ${loc.detail}` : ""}</span>
                )}
              </span>
            </div>
          );
        })}
        {typed.length >= 2 && !exact && (
          <div onClick={() => pickPlace({ id: null, location_name: typed }, fieldName)}
            className="p-2.5 text-sm cursor-pointer flex items-center gap-2.5 bg-[#F4F6EC] hover:bg-[#E5EBCF]">
            <PlusCircle className="w-4 h-4 shrink-0 text-[#50583A]" />
            <span className="min-w-0">
              <span className="block text-[11px] text-[#5E6352]">Add a new place named:</span>
              <span className="block truncate font-bold text-[#3C4330]">{typed}</span>
            </span>
          </div>
        )}
      </div>
    );
  };

  const handleSelectType = (item) => {
    setSelectedActivityType(item);
    setActivityTypeQuery(item.title);
    setShowFromViaTo(item.involve_transport);
    setIsTypesDropdownOpen(false);
  };

  const handleClearActivityTypeSearch = () => {
    setActivityTypeQuery("");
    setSelectedActivityType(null);
    setActivityTypesData([]);
  };

  const handleSelectLocation = (locItem, fieldName) => {
    if (fieldName === "main") { setSelectedMainLocation(locItem); setMainLocationQuery(locItem.location_name); }
    else if (fieldName === "start") { setSelectedStartLoc(locItem); setStartLocQuery(locItem.location_name); }
    else if (fieldName === "via") { setSelectedViaLoc(locItem); setViaLocQuery(locItem.location_name); }
    else if (fieldName === "end") { setSelectedEndLoc(locItem); setEndLocQuery(locItem.location_name); }
    setLocationResults([]);
    setActiveLocField(null);
  };

  // ==========================================
  // 4. RESET / EDIT / SAVE / DELETE
  // ==========================================
  const resetForm = useCallback(() => {
    setSelectedActivityType(null);
    setActivityTypeQuery("");
    setMainLocationQuery(""); setSelectedMainLocation(null);
    setStartLocQuery(""); setSelectedStartLoc(null);
    setViaLocQuery(""); setSelectedViaLoc(null);
    setEndLocQuery(""); setSelectedEndLoc(null);
    setShowFromViaTo(false);
    setIncludeTransitFee(false);
    setTransitFee("");
    setTransitFeePer("Pax");
    setIsOptional(false);
    setOptionalPrice("");
    setMoment("1_MORNING");
    setEditingTempId(null);
  }, []);

  const handleEditActivity = (act) => {
    setEditingTempId(act.temp_id);

    setSelectedActivityType({
      id: act.activity_type_id,
      title: act.activity_type_title,
      involve_transport: act.involve_transport,
    });
    setActivityTypeQuery(act.activity_type_title || "");
    setShowFromViaTo(!!act.involve_transport);

    if (act.involve_transport) {
      setSelectedStartLoc(act.start_location_id ? { id: act.start_location_id, location_name: act.start_location_name } : null);
      setStartLocQuery(act.start_location_name || "");
      setSelectedViaLoc(act.via_location_id ? { id: act.via_location_id, location_name: act.via_location_name } : null);
      setViaLocQuery(act.via_location_name || "");
      setSelectedEndLoc(act.end_location_id ? { id: act.end_location_id, location_name: act.end_location_name } : null);
      setEndLocQuery(act.end_location_name || "");
    } else {
      setSelectedMainLocation(act.main_location_id ? { id: act.main_location_id, location_name: act.main_location_name } : null);
      setMainLocationQuery(act.main_location_name || "");
    }

    setMoment(act.moment || "1_MORNING");
    setIncludeTransitFee(!!act.transit_fee_included);
    setTransitFee(act.transit_fee != null ? String(act.transit_fee) : "");
    setTransitFeePer(act.transit_fee_per || "Pax");
    setIsOptional(!!act.is_optional);
    setOptionalPrice(act.optional_activity_price != null ? String(act.optional_activity_price) : "");
    setPricePer(act.price_per || "PerPersonal");
  };

  const handleCancelEdit = () => resetForm();

  const handleAddOrUpdateActivity = () => {
    if (!selectedActivityType) return toast.error("Please pick an activity type");
    if (showFromViaTo && (!selectedStartLoc || !selectedEndLoc))
      return toast.error("Transport activities require both Start and End");
    if (!showFromViaTo && !selectedMainLocation)
      return toast.error("Please select a location");
    if (isOptional && (!optionalPrice || parseFloat(optionalPrice) <= 0))
      return toast.error("Enter a valid optional price");

    const data = {
      activity_type_id: selectedActivityType.id,
      activity_type_title: selectedActivityType.title,
      involve_transport: showFromViaTo,
      main_location_id: selectedMainLocation?.id || null,
      main_location_name: selectedMainLocation?.location_name || "",
      start_location_id: selectedStartLoc?.id || null,
      start_location_name: selectedStartLoc?.location_name || "",
      via_location_id: selectedViaLoc?.id || null,
      via_location_name: selectedViaLoc?.location_name || "",
      end_location_id: selectedEndLoc?.id || null,
      end_location_name: selectedEndLoc?.location_name || "",
      moment,
      transit_fee_included: includeTransitFee,
      transit_fee: includeTransitFee ? parseFloat(transitFee || 0) : null,
      transit_fee_per: includeTransitFee ? transitFeePer : null,
      is_optional: isOptional,
      // Included activities can carry a price too (flights, transfers, guide fees); empty = free.
      optional_activity_price: isOptional || parseFloat(optionalPrice || 0) > 0 ? parseFloat(optionalPrice || 0) : null,
      price_per: isOptional || parseFloat(optionalPrice || 0) > 0 ? pricePer : null,
    };

    let updatedList;
    if (editingTempId) {
      updatedList = stagedActivities.map((a) =>
        a.temp_id === editingTempId ? { ...data, temp_id: editingTempId } : a
      );
      toast.success("Activity updated!");
    } else {
      updatedList = [
        ...stagedActivities,
        { ...data, temp_id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 9)}` },
      ];
      toast.success("Activity added to draft!");
    }

    updateLocalStorage(updatedList);
    resetForm();
  };

  const handleRemoveActivity = (tempId) => {
    const updatedList = stagedActivities.filter((a) => a.temp_id !== tempId);
    updateLocalStorage(updatedList);
    if (editingTempId === tempId) resetForm();
  };

  const handleSaveAndClose = () => {
    if (onSaveActivities) onSaveActivities(stagedActivities);
    toast.success(`Saved ${stagedActivities.length} activities for Day ${dayIndex}`);
    localStorage.removeItem(STORAGE_KEY); // clear draft — parent now has it
    onClose();
  };

  // ==========================================
  // 5. RENDER
  // ==========================================
  // Shown over the whole page (a portal), so the side menu never covers it
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#25291E]/75 backdrop-blur-md animate-in fade-in duration-200 text-[#25291E]">
      <div className="bg-white border border-[#DDE2CC] w-full max-w-3xl overflow-hidden shadow-[0_20px_60px_-15px_rgba(15,42,46,0.3)] flex flex-col max-h-[90vh]">

        {/* HEADER */}
        <div className="flex items-center justify-between p-5 border-b border-[#DDE2CC] bg-[#F4F6EC]/50">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-[#E5EBCF] border border-[#50583A]/20 flex items-center justify-center text-[#3C4330]">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#25291E]">
                Day {dayIndex} Activities
              </h3>
              <p className="text-xs text-[#5E6352]">
                {editingTempId ? "Editing an activity — update or cancel" : "Add transfers, game drives & optional excursions"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#5E6352] hover:text-[#25291E] bg-transparent hover:bg-[#F4F6EC] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* EDITING BANNER */}
        {editingTempId && (
          <div className="px-5 py-2.5 bg-[#F1F4E4] border-b border-[#C9D49A]/40 flex items-center justify-between text-xs">
            <span className="font-semibold text-[#4A5230] flex items-center gap-1.5">
              <Pencil className="w-3.5 h-3.5" />
              Editing mode — changes will update the staged activity
            </span>
            <button
              onClick={handleCancelEdit}
              className="font-bold text-[#8E2A1F] hover:underline flex items-center gap-1"
            >
              <XCircle className="w-3.5 h-3.5" /> Cancel
            </button>
          </div>
        )}

        {/* BODY */}
        <div className="p-5 space-y-5 overflow-y-auto custom-scrollbar">

          {/* 1. ACTIVITY TYPE */}
          <div className="relative">
            <label className="text-xs font-semibold uppercase tracking-widest text-[#25291E]/80 mb-1.5 block">
              Activity type
            </label>
            <div className="relative flex items-center group">
              <Search className="absolute left-3.5 w-4 h-4 text-[#5E6352] pointer-events-none" />
              <input
                type="text"
                placeholder="Search activity (e.g. Game Drive, Transfer)..."
                value={activityTypeQuery}
                onChange={(e) => {
                  setActivityTypeQuery(e.target.value);
                  if (selectedActivityType) setSelectedActivityType(null);
                }}
                className="w-full bg-white border border-[#DDE2CC] pl-10 pr-10 py-2.5 text-sm focus:outline-none focus:border-[#50583A] focus:ring-2 focus:ring-[#50583A]/20"
              />
              {activityTypeQuery && (
                <button
                  type="button"
                  onClick={handleClearActivityTypeSearch}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#5E6352] hover:text-[#25291E]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {isTypesLoading && (
              <div className="absolute top-full left-0 right-0 mt-2 p-3 bg-white border border-[#DDE2CC] z-20 text-xs text-[#5E6352]">
                Searching activities...
              </div>
            )}
            {isTypesDropdownOpen && !selectedActivityType && !isTypesLoading && activityTypeQuery.trim().length >= 2
              && typesSearchedFor === activityTypeQuery.trim() && (
              <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-[#DDE2CC] shadow-lg max-h-64 overflow-y-auto divide-y divide-[#DDE2CC]/60">
                {activityTypesData.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => handleSelectType(item)}
                    className="p-3 cursor-pointer text-sm hover:bg-[#E5EBCF] flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold">{item.title}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                    {item.is_custom && (
                      <span className="text-[10px] font-semibold text-[#5E6352] bg-[#F4F6EC] px-1.5 py-0.5 border border-[#DDE2CC]">Your company</span>
                    )}
                    {item.involve_transport && (
                      <span className="text-[10px] font-bold uppercase tracking-widest bg-[#E2EEF4] text-[#1D4E68] px-2 py-0.5 border border-[#1D4E68]/20 flex items-center gap-1">
                        <Bus className="w-3 h-3" /> Transport
                      </span>
                    )}
                    </span>
                  </div>
                ))}
                {!activityTypesData.some((t) => t.title.toLowerCase() === activityTypeQuery.trim().toLowerCase()) && (
                  <>
                    <button type="button" disabled={isCreating} onClick={() => createActivityType(false)}
                      className="w-full text-left p-3 flex items-center gap-2.5 bg-[#F4F6EC] hover:bg-[#E5EBCF] disabled:opacity-60">
                      {isCreating ? <Loader2 className="w-5 h-5 shrink-0 animate-spin text-[#50583A]" /> : <PlusCircle className="w-5 h-5 shrink-0 text-[#50583A]" />}
                      <span className="min-w-0">
                        <span className="block text-[11px] text-[#5E6352]">Create a new activity named:</span>
                        <span className="block truncate text-sm font-bold text-[#3C4330]">{activityTypeQuery.trim()}</span>
                      </span>
                    </button>
                    <button type="button" disabled={isCreating} onClick={() => createActivityType(true)}
                      className="w-full text-left px-3 py-2 flex items-center gap-2.5 text-xs text-[#1D4E68] hover:bg-[#E2EEF4] disabled:opacity-60">
                      <Bus className="w-4 h-4 shrink-0" /> …or as a transfer (from → to)
                    </button>
                    <p className="px-3 py-2 text-[11px] text-[#5E6352]">Saved for your company only and listed in your Content library. Set its price on the day as usual.</p>
                  </>
                )}
              </div>
            )}
          </div>

          {/* 2. LOCATIONS */}
          {showFromViaTo ? (
            <div className="p-4 bg-[#F4F6EC]/60 border border-[#DDE2CC] space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1D4E68]">
                <div className="w-7 h-7 bg-[#E2EEF4] flex items-center justify-center">
                  <Bus className="w-4 h-4 text-[#1D4E68]" />
                </div>
                <span className="uppercase tracking-widest">Transport route details</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {["start", "via", "end"].map((field) => (
                  <div key={field} className="relative">
                    <label className="text-[11px] font-semibold text-[#5E6352] mb-1 block uppercase tracking-widest">
                      {field === "via" ? "Via (optional)" : `To (${field === "start" ? "Start" : "Destination"})`}
                    </label>
                    <input
                      type="text"
                      placeholder={field === "start" ? "e.g. Arusha" : field === "via" ? "e.g. Karatu" : "e.g. Serengeti"}
                      value={field === "start" ? startLocQuery : field === "via" ? viaLocQuery : endLocQuery}
                      onChange={(e) => handleLocationInputChange(e.target.value, field)}
                      className="w-full bg-white border border-[#DDE2CC] px-3 py-2 text-sm focus:outline-none focus:border-[#50583A]"
                    />
                    {placeList(field, "max-h-48")}
                  </div>
                ))}
              </div>
              <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#DDE2CC]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIncludeTransitFee(!includeTransitFee)}
                    className={`relative rounded-3xl inline-flex h-5 w-10 items-center transition-colors ${
                      includeTransitFee ? "bg-[#50583A]" : "bg-[#DDE2CC]"
                    }`}
                  >
                    <span className={`inline-block rounded-full h-3.5 w-3.5 bg-white shadow-sm transition-transform ${
                      includeTransitFee ? "translate-x-5" : "translate-x-1"
                    }`} />
                  </button>
                  <span className="text-xs font-semibold">Include park transit fee</span>
                </div>
                {includeTransitFee && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="number"
                      placeholder="Base Rate ($)"
                      value={transitFee}
                      onChange={(e) => setTransitFee(e.target.value)}
                      className="w-28 bg-white border border-[#DDE2CC] px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-[#50583A]"
                    />
                    <select
                      value={transitFeePer}
                      onChange={(e) => setTransitFeePer(e.target.value)}
                      className="bg-white border border-[#DDE2CC] px-2 py-1.5 text-xs font-semibold focus:outline-none focus:border-[#50583A]"
                    >
                      <option value="Pax">Per Pax</option>
                      <option value="Group">Per Group</option>
                      <option value="Vehicle">Per Vehicle</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="relative">
              <label className="text-xs font-semibold uppercase tracking-widest text-[#25291E]/80 mb-1.5 block">
                Activity location / spot
              </label>
              <div className="relative group">
                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6352] pointer-events-none" />
                <input
                  type="text"
                  placeholder="Place, destination or lodge, e.g. Ngorongoro Crater Floor"
                  value={mainLocationQuery}
                  onChange={(e) => handleLocationInputChange(e.target.value, "main")}
                  className="w-full bg-white border border-[#DDE2CC] pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#50583A]"
                />
              </div>
              {placeList("main")}
            </div>
          )}

          {/* 3. MOMENT & OPTIONAL */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="text-xs font-semibold uppercase tracking-widest text-[#25291E]/80 mb-1.5 block">
                Time / Moment
              </label>
              <div className="relative">
                <select
                  value={moment}
                  onChange={(e) => setMoment(e.target.value)}
                  className="w-full bg-white border border-[#DDE2CC] px-3 py-2.5 text-sm font-medium focus:outline-none focus:border-[#50583A] appearance-none pr-9"
                >
                  <option value="1_MORNING">Morning Excursion</option>
                  <option value="2_AFTERNOON">Afternoon Excursion</option>
                  <option value="3_EVENING">Evening / Sundowner</option>
                  <option value="4_NIGHT">Night Safari</option>
                  <option value="5_FULL_DAY">Full Day Activity</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6352] pointer-events-none" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold uppercase tracking-widest text-[#25291E]/80">
                  Optional activity?
                </label>
                <button
                  type="button"
                  onClick={() => setIsOptional(!isOptional)}
                  className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors ${
                    isOptional ? "bg-[#50583A]" : "bg-[#DDE2CC]"
                  }`}
                >
                  <span className={`inline-block h-3.5 w-3.5 bg-white rounded-full shadow-sm transition-transform ${
                    isOptional ? "translate-x-5" : "translate-x-1"
                  }`} />
                </button>
              </div>
              {isOptional ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    placeholder="Base Price ($)"
                    value={optionalPrice}
                    onChange={(e) => setOptionalPrice(e.target.value)}
                    className="w-1/2 bg-white border border-[#DDE2CC] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#50583A]"
                  />
                  <select
                    value={pricePer}
                    onChange={(e) => setPricePer(e.target.value)}
                    className="w-1/2 bg-white border border-[#DDE2CC] px-2 py-2 text-sm font-semibold focus:outline-none focus:border-[#50583A]"
                  >
                    <option value="PerPersonal">Per Person</option>
                    <option value="PerGroup">Per Group</option>
                    <option value="PerVehicle">Per Vehicle</option>
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#1E5A3B] py-2 px-3 flex items-center gap-2 bg-[#E3F1E8] border border-[#1E5A3B]/20">
                    <Check className="w-3.5 h-3.5" /> Included in base itinerary
                  </div>
                  {/* Cost to include in the price (e.g. a flight or transfer); empty = free. Not shown to guests. */}
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      placeholder="Cost ($), empty = free"
                      value={optionalPrice}
                      onChange={(e) => setOptionalPrice(e.target.value)}
                      className="w-1/2 bg-white border border-[#DDE2CC] px-3 py-2 text-sm font-mono focus:outline-none focus:border-[#50583A]"
                    />
                    <select
                      value={pricePer}
                      onChange={(e) => setPricePer(e.target.value)}
                      className="w-1/2 bg-white border border-[#DDE2CC] px-2 py-2 text-sm font-semibold focus:outline-none focus:border-[#50583A]"
                    >
                      <option value="PerPersonal">Per Person</option>
                      <option value="PerGroup">Per Group</option>
                      <option value="PerVehicle">Per Vehicle</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 4. ADD / UPDATE BUTTON */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleAddOrUpdateActivity}
              className="flex-1 py-3 bg-[#50583A] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#434A30] transition-all shadow-lg shadow-[#50583A]/25"
            >
              {editingTempId ? (
                <>
                  <Check className="w-4 h-4" /> Update activity
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" /> Add activity to day {dayIndex}
                </>
              )}
            </button>
            {editingTempId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-4 py-3 bg-white border border-[#DDE2CC] text-[#25291E] text-sm font-semibold hover:bg-[#F4F6EC]"
              >
                Cancel
              </button>
            )}
          </div>

          {/* 5. STAGED LIST */}
          {stagedActivities.length > 0 && (
            <div className="pt-3 border-t border-[#DDE2CC] space-y-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#5E6352] block">
                Staged activities ({stagedActivities.length})
              </span>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                {stagedActivities.map((act) => {
                  const isBeingEdited = editingTempId === act.temp_id;
                  return (
                    <div
                      key={act.temp_id}
                      className={`p-3 border flex items-start justify-between text-xs group transition-colors ${
                        isBeingEdited
                          ? "bg-[#F1F4E4] border-[#C9D49A]"
                          : "bg-white border-[#DDE2CC] hover:border-[#50583A]/40"
                      }`}
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="font-bold text-[#25291E] flex items-center gap-2 flex-wrap">
                          <span className="truncate">{act.activity_type_title}</span>
                          <span className="text-[10px] font-bold uppercase tracking-widest bg-[#F4F6EC] text-[#5E6352] px-2 py-0.5 border border-[#DDE2CC]">
                            {act.moment.replace(/_/g, " ")}
                          </span>
                          {act.is_optional && (
                            <span className="text-[10px] font-bold uppercase tracking-widest bg-[#F1F4E4] text-[#4A5230] px-2 py-0.5 border border-[#C9D49A]/30">
                              Optional
                            </span>
                          )}
                          {isBeingEdited && (
                            <span className="text-[10px] font-bold uppercase tracking-widest bg-[#E5EBCF] text-[#3C4330] px-2 py-0.5 border border-[#50583A]/40">
                              Editing
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#5E6352] flex items-center gap-1.5">
                          <MapPin className="w-3 h-3 text-[#50583A] shrink-0" />
                          {act.involve_transport ? (
                            <span className="truncate">
                              {act.start_location_name} ➔ {act.via_location_name ? `${act.via_location_name} ➔ ` : ""}{act.end_location_name}
                            </span>
                          ) : (
                            <span className="truncate">{act.main_location_name || "Location set"}</span>
                          )}
                        </div>
                        {(act.transit_fee_included || Number(act.optional_activity_price) > 0) && (
                          <div className="text-[10px] font-mono font-semibold text-[#1E5A3B] bg-[#E3F1E8] border border-[#1E5A3B]/15 px-2 py-1 inline-flex flex-wrap items-center gap-1">
                            {act.transit_fee_included && `Transit: $${act.transit_fee}/${act.transit_fee_per}`}
                            {act.transit_fee_included && Number(act.optional_activity_price) > 0 && <span className="text-[#1E5A3B]/40">|</span>}
                            {Number(act.optional_activity_price) > 0 && `${act.is_optional ? "Optional" : "Included"}: $${act.optional_activity_price}/${act.price_per}`}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 ml-2">
                        <button
                          type="button"
                          onClick={() => handleEditActivity(act)}
                          className="text-[#5E6352] hover:text-[#3C4330] hover:bg-[#E5EBCF] p-2 rounded-lg transition-colors"
                          title="Edit activity"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveActivity(act.temp_id)}
                          className="text-[#5E6352]/60 hover:text-[#8E2A1F] hover:bg-[#FBE5E2] p-2 rounded-lg transition-colors"
                          title="Delete activity"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="p-4 border-t border-[#DDE2CC] bg-[#F4F6EC]/50 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-semibold text-[#25291E] bg-white border border-[#DDE2CC] hover:bg-[#F4F6EC]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveAndClose}
            className="px-5 py-2.5 text-xs font-bold text-white bg-[#50583A] flex items-center gap-1.5 hover:bg-[#434A30] shadow-lg shadow-[#50583A]/25"
          >
            <Check className="w-4 h-4" /> Save & close draft
          </button>
        </div>

        <style jsx>{`
          .custom-scrollbar::-webkit-scrollbar { width: 6px; }
          .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
          .custom-scrollbar::-webkit-scrollbar-thumb { background: #DDE2CC; border-radius: 999px; }
          .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #CDD3B8; }
        `}</style>
      </div>
    </div>
  , document.body);
}
