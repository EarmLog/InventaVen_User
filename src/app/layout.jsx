import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { ProveedorSesion } from "@/context/SesionContext";
import { ProveedorConfiguracion } from "@/context/ConfiguracionContext";
import { ProveedorTema } from "@/context/TemaContext";
import { ProveedorVoz } from "@/context/VozContext";
import ProveedorPWA from "@/components/ui/ProveedorPWA";
import ProveedorAccesibilidad from "@/components/proveedores/ProveedorAccesibilidad";
import InterruptorAumento from "@/components/ui/InterruptorAumento";
import NarradorAcciones from "@/components/proveedores/NarradorAcciones";
import NarradorPantalla from "@/components/proveedores/NarradorPantalla";
import BotonEscucharPantalla from "@/components/ui/BotonEscucharPantalla";
import SesionImpersonada from "@/components/modules/auth/SesionImpersonada";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata = {
  title: {
    default: "InventaVen | Inventario, POS y análisis",
    template: "%s | InventaVen",
  },
  description:
    "Gestiona tu inventario, punto de venta, facturas y análisis con InventaVen.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "InventaVen",
  },
};

export const viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
};

const scriptTema = `(function(){try{var t=localStorage.getItem('inventaven-tema');if(t==='oscuro'){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}else{document.documentElement.style.colorScheme='light';}}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptTema }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ProveedorSesion>
          <ProveedorConfiguracion>
            <ProveedorTema>
              <ProveedorVoz>
                <NarradorAcciones />
                <NarradorPantalla />
                <BotonEscucharPantalla />
                <ProveedorPWA />
                <ProveedorAccesibilidad />
                <InterruptorAumento />
                <SesionImpersonada />
                {children}
                <Toaster
                  position="bottom-right"
                  richColors
                  toastOptions={{ style: { borderRadius: "12px" } }}
                />
              </ProveedorVoz>
            </ProveedorTema>
          </ProveedorConfiguracion>
        </ProveedorSesion>
      </body>
    </html>
  );
}
