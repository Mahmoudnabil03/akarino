import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Alexandria, IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { FirebaseSessionSync } from "@/components/auth/firebase-session-sync";
import { I18nProvider } from "@/components/i18n/i18n-provider";
import { getLanguage } from "@/lib/i18n/language";
import { runWithLanguage } from "@/lib/i18n/server-language";

const alexandria = Alexandria({ subsets: ["arabic", "latin"], variable: "--font-alexandria", display: "swap" });
const ibmPlex = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600"], variable: "--font-ibm", display: "swap" });

export const metadata: Metadata = {
  title: { default: "عقارينو | مكتب المبيعات العقارية", template: "%s | عقارينو" },
  description: "منصة مبيعات عقارية تدير الوحدات والمحادثات والعملاء والمواعيد.",
  applicationName: "Akarino",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#190a0b" };

const themeScript = `(function(){try{var t=localStorage.getItem("akarino-theme");document.documentElement.setAttribute("data-theme",t==="light"?"light":"dark")}catch(e){}})()`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = await getLanguage();
  return runWithLanguage(language, () => (
    <html lang={language} dir={language === "ar" ? "rtl" : "ltr"} data-theme="dark" suppressHydrationWarning className={`${alexandria.variable} ${ibmPlex.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <FirebaseSessionSync />
        {/* Facebook Login SDK for the "Assets" Meta app (1256641333694154), Graph API v24.0. */}
        <Script id="facebook-jssdk" strategy="afterInteractive">
          {`window.fbAsyncInit = function() {
    FB.init({
      appId      : '1256641333694154',
      cookie     : true,
      xfbml      : true,
      version    : 'v24.0'
    });

    FB.AppEvents.logPageView();   

  };

  (function(d, s, id){
     var js, fjs = d.getElementsByTagName(s)[0];
     if (d.getElementById(id)) {return;}
     js = d.createElement(s); js.id = id;
     js.src = "https://connect.facebook.net/en_US/sdk.js";
     fjs.parentNode.insertBefore(js, fjs);
   }(document, 'script', 'facebook-jssdk'));`}
        </Script>
        <I18nProvider initialLanguage={language}><ToastProvider>{children}</ToastProvider></I18nProvider>
      </body>
    </html>
  ));
}
