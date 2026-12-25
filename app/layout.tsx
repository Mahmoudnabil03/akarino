import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Lexend_Deca, Readex_Pro } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/toast";
import { FirebaseSessionSync } from "@/components/auth/firebase-session-sync";
import { I18nProvider } from "@/components/i18n/i18n-provider";
import { getLanguage } from "@/lib/i18n/language";
import { runWithLanguage } from "@/lib/i18n/server-language";

// Readex Pro is the Arabic/Latin UI face; Lexend Deca is the HubSpot-style Latin
// face and falls in seamlessly for English and mixed-script snippets.
const readex = Readex_Pro({ subsets: ["arabic", "latin"], variable: "--font-readex", display: "swap" });
const lexend = Lexend_Deca({ subsets: ["latin"], variable: "--font-lexend", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const language = await getLanguage();
  if (language === "en") {
    return {
      title: { default: "Akarino | Real Estate Sales Desk", template: "%s | Akarino" },
      description: "A real estate sales platform for managing listings, conversations, leads, and viewings.",
      applicationName: "Akarino",
    };
  }
  return {
    title: { default: "عقارينو | مكتب المبيعات العقارية", template: "%s | عقارينو" },
    description: "منصة مبيعات عقارية تدير الوحدات والمحادثات والعملاء والمواعيد.",
    applicationName: "Akarino",
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#131417" };

const themeScript = `(function(){try{var t=localStorage.getItem("akarino-theme");document.documentElement.setAttribute("data-theme",t==="light"?"light":"dark")}catch(e){}})()`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = await getLanguage();
  return runWithLanguage(language, () => (
    <html lang={language} dir={language === "ar" ? "rtl" : "ltr"} data-theme="dark" suppressHydrationWarning className={`${readex.variable} ${lexend.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <FirebaseSessionSync />
        <Script id="meta-pixel-base" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){
            if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;
            s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)
          }(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
          fbq('init','1134165906136665');
          fbq('track','PageView');`}
        </Script>
        <noscript><img height="1" width="1" style={{ display: "none" }} alt="" src="https://www.facebook.com/tr?id=1134165906136665&ev=PageView&noscript=1" /></noscript>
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
