import { useState } from 'react';
import { Routes, Route, BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';

import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css'; 

// ========================= 1.AUTH , LOGINS & REGISTRATION PAGES.........
import LogInPage from './Authentication/Login';
import AuthProvider from './Apis/AuthProvider';
import ProtectPages from './Apis/protect_pages';
import AutoRedirectorAuthenticatedUsers from './Apis/Redirector';

//==========================1.1 REGISTRATIONS======================
import PersonalDetailStep1Page from './Authentication/ManagerReg/PersonalReg';
import VerifyEmailByOTPpage from './Authentication/ManagerReg/OptPage';
import CompanyDetailsStep3Page from './Authentication/ManagerReg/CompanyReg';


//============================================================
//======================== OTHERS ===============
import NotFoundComponent from './Component/NotFound';
 
  
  




//==================== 2.==FORGOT PASSWORD====================
import EnterEmailToResetPasswordPage from './Authentication/ForgotPassword/EnterEmail';
import EnterOTPToResetPasswordPage from './Authentication/ForgotPassword/EnterOTP';
import PasswordResetPage from './Authentication/ForgotPassword/ResetPassword';







//=======================3. OUTLATES   ============================
import ManagerOutlets from './Outlet/Manager';
import StaffOutlets from './Outlet/Staff';







//========================4. GLOBAL SHARES PAGES (ACCESS BY BOTH ROLES)=============
import ClientListGlobal from './GlobalShare/ClientPage/ClientList';   // 1. Clients 
import CreateClientInformationGlobal from './GlobalShare/ClientPage/CreateClient';
import CreateClientRequestInformationGlobal from './GlobalShare/ClientPage/CreateRequest';
import PreviewClientInformationGlobal from './GlobalShare/ClientPage/PreviewClient';

import ItineraryMainGlobal from './GlobalShare/Itinerary/MainPage'; // 2. Itineraries
import CreateQuoteGlobal from './GlobalShare/Itinerary/Create/CreateItinerary';// 3. Create new 
import ListItinerariesWithVersionGlobal  from './GlobalShare/Itinerary/List/ListItinerary';// 4. List
import ItineraryEditingCenterGlobal from './GlobalShare/Itinerary/Edit/EditingCenter'; // 3 Editing












//======================4. MANAGER PAGES=================================== 
import ManagerDashboardPage from './ManagerPages/DashBoard';
import ManagerProfilePage from './ManagerPages/Profile';
import ManagerStaffPage from './ManagerPages/Staff/StaffPage';
import ListCompaniesToManagerPage from './ManagerPages/Companies/listCompany';
import PreviewEditPage from "./GlobalShare/Itinerary/PreviewEdit/PreviewEditPage";
import StyleDesignPage from './ManagerPages/StyleDesign/StyleDesign';
import RequestCardSettings from './ManagerPages/RequestCard/RequestCardSettings';
import QuoteTermsSettings from './ManagerPages/QuoteTerms/QuoteTermsSettings';
import TermsDocumentsPage from './ManagerPages/TermsDocuments/TermsDocumentsPage';
import WebsiteRequestsPage from './GlobalShare/WebsiteRequests/WebsiteRequestsPage';
import AccommodationsPage from './GlobalShare/Accommodations/AccommodationsPage';
import ContentLibraryPage from './GlobalShare/ContentLibrary/ContentLibraryPage';
import LodgeFormPage from './GlobalShare/Accommodations/LodgeFormPage';
import LodgeRatesPage from './GlobalShare/Accommodations/LodgeRatesPage';
import MainManagerSettingPage from './ManagerPages/Settings/MainSettings';




//=======================5.STAFF PAGES =======================
import StaffDashboardPage from './StaffPages/Dashboard';
import StaffProfilePage from './StaffPages/Profile';
import MainStaffSettingPage from './StaffPages/Settings/MainSetting';



//=============================================================
//              --        PREVIEW       ----
//=============================================================
import PreviewDigitalPageItineraryMain from './SafariPreview/DigitalPage/MainPage/MainDigitalPreview';

//=============================================================
//              --        DOWNLOADING       ----
//=============================================================
import PricingDownloadToPdf from './SafariPreview/Pricing/DownloadPdf';
import ItineraryDownloadToPdf from './SafariPreview/PdfPage/MainPdf/DownloadPdf';
import RequestCardPage from './RequestCard/RequestCardPage';


function App() {


  return (
    <>
    <BrowserRouter>
    <AuthProvider> 
        <Routes>



          {/* registrations and logins  */}
          <Route path='/register' element={
            <AutoRedirectorAuthenticatedUsers>
                    <PersonalDetailStep1Page/>
            </AutoRedirectorAuthenticatedUsers>
            } />
          <Route path="/verify-email" element={
            <AutoRedirectorAuthenticatedUsers>
                  <VerifyEmailByOTPpage />
            </AutoRedirectorAuthenticatedUsers>
            } />
          <Route path="/company-details" element={
            <AutoRedirectorAuthenticatedUsers>
                   <CompanyDetailsStep3Page /> 
            </AutoRedirectorAuthenticatedUsers>
            } />
 
          <Route path='/' element={
            <AutoRedirectorAuthenticatedUsers>
                    <LogInPage/>   
            </AutoRedirectorAuthenticatedUsers>
            } />


 




          {/* forgot Password  */}
          <Route path='/reset-password' element={
            <AutoRedirectorAuthenticatedUsers>
                  <EnterEmailToResetPasswordPage/>
            </AutoRedirectorAuthenticatedUsers>
            } />
          <Route path='/validate-email-otp' element={
            <AutoRedirectorAuthenticatedUsers>
                 <EnterOTPToResetPasswordPage/>
            </AutoRedirectorAuthenticatedUsers>
            } />
          <Route path='/reset-password-confirmation' element={
            <AutoRedirectorAuthenticatedUsers>
                        <PasswordResetPage/>
            </AutoRedirectorAuthenticatedUsers>
            } />







       
          {/* system public pages  */}
          {/* ================FOR PREVIEW =================  */}
          <Route path='preview/safari/itinerary/:client_id/:version_id'
           element={<PreviewDigitalPageItineraryMain/>} />
         
          {/* ================FOR DOWNLOADING =================  */}
          <Route path="/print/:client_id/:version_id" element={<ItineraryDownloadToPdf />}/>
          <Route path="/print/pricing/:client_id/:version_id" element={<PricingDownloadToPdf />}/>

          {/* ================ WEBSITE REQUEST CARD (guests, no sign-in) =================  */}
          <Route path="/request/:companyId" element={<RequestCardPage />}/>

 



   
 
          {/* MANAGER Routes  */}
          <Route path='dashboard/manager' element={
                <ProtectPages allowedRole="MANAGER">
                    <ManagerOutlets/>
                </ProtectPages>  
             } >

               <Route index element={<ManagerDashboardPage/>} />
               <Route path='profile/manager/' element={<ManagerProfilePage/>} />
               <Route path='settings/' element={<MainManagerSettingPage/>} />
               <Route path='staff/' element={<ManagerStaffPage/>} />
               <Route path='companies/' element={<ListCompaniesToManagerPage/>} />
               <Route path='style-design/' element={<StyleDesignPage/>} />
               <Route path='website-card/' element={<RequestCardSettings/>} />
               <Route path='quote-terms/' element={<QuoteTermsSettings/>} />
               <Route path='terms-conditions/' element={<TermsDocumentsPage/>} />
               <Route path='website-requests/' element={<WebsiteRequestsPage base="/dashboard/manager"/>} />
               <Route path='content-library/' element={<ContentLibraryPage/>} /> <Route path='accommodations/' element={<AccommodationsPage/>} /> <Route path='accommodations/new' element={<LodgeFormPage/>} /> <Route path='accommodations/:lodgeId/edit' element={<LodgeFormPage/>} /> <Route path='accommodations/:lodgeId/rates' element={<LodgeRatesPage/>} />
      
               {/* clients  */}
               <Route path='clients/list/' element={<ClientListGlobal/>} />
               <Route path='clients/create/' element={<CreateClientInformationGlobal/>} />
               <Route path='clients/create/request/:clientId' element={<CreateClientRequestInformationGlobal/>} />
               <Route path='clients/preview/:clientId' element={<PreviewClientInformationGlobal/>} />

               {/* Itinerary  */}
               <Route path='itinerary/create/:clientId' element={<ItineraryMainGlobal/>} />
               <Route path='quote/create/gate/' element={<CreateQuoteGlobal/>} />
               <Route path='quotes/list/' element={<ListItinerariesWithVersionGlobal/>} />
               <Route path='quotes/editing/:clientId/:versionId' element={<ItineraryEditingCenterGlobal/>} />
               <Route path='quotes/preview-edit/:clientId/:versionId' element={<PreviewEditPage/>} />


          </Route>






          {/* STAFF Routes  */}
          <Route path='staff/dashboard' element={
            <ProtectPages allowedRole="STAFF"> 
                 <StaffOutlets/>
            </ProtectPages>
          } >

            <Route index element={<StaffDashboardPage/>} />
            <Route path='profile/' element={<StaffProfilePage/>} />
            <Route path='settings/' element={<MainStaffSettingPage/>} />
            <Route path='website-requests/' element={<WebsiteRequestsPage base="/staff/dashboard"/>} />
            <Route path='content-library/' element={<ContentLibraryPage/>} /> <Route path='accommodations/' element={<AccommodationsPage/>} /> <Route path='accommodations/new' element={<LodgeFormPage/>} /> <Route path='accommodations/:lodgeId/edit' element={<LodgeFormPage/>} /> <Route path='accommodations/:lodgeId/rates' element={<LodgeRatesPage/>} />


            {/* clients  */}
              <Route path='clients/list/' element={<ClientListGlobal/>} />
              <Route path='clients/create/' element={<CreateClientInformationGlobal/>} />
              <Route path='clients/create/request/:clientId' element={<CreateClientRequestInformationGlobal/>} />
              <Route path='clients/preview/:clientId' element={<PreviewClientInformationGlobal/>} />



             {/* Itinerary  */}
               <Route path='itinerary/create/:clientId' element={<ItineraryMainGlobal/>} />
               <Route path='quote/create/gate/' element={<CreateQuoteGlobal/>} />
               <Route path='quotes/list/' element={<ListItinerariesWithVersionGlobal/>} />
               <Route path='quotes/editing/:clientId/:versionId' element={<ItineraryEditingCenterGlobal/>} />
               <Route path='quotes/preview-edit/:clientId/:versionId' element={<PreviewEditPage/>} />


          </Route>


          <Route path='*' element={<NotFoundComponent/>} />



        </Routes>
      <ToastContainer 
        position="top-right"
        autoClose={4000}       
        newestOnTop={true}     
        closeOnClick={true}
        rtl={false}
        pauseOnFocusLoss={false} 
        draggable={true}
        pauseOnHover={true}
        theme="colored"         // "colored", "dark", au "light"
      />
    <Toaster richColors position='top-left' />
    </AuthProvider>
    </BrowserRouter>
    

    </>
  )
}

export default App
