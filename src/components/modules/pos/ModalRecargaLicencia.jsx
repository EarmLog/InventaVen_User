"use client";

import { MessageCircle, ShieldCheck, Phone, CheckCircle2, Copy } from "lucide-react";
import Modal from "@/components/ui/Modal";
import Boton from "@/components/ui/Boton";
import { toast } from "sonner";

export default function ModalRecargaLicencia({ abierto, perfil, onCerrar }) {
  const telefono = "04243447402";
  const telefonoFormateado = "0424 344 7402";
  const negocio = perfil?.nombreNegocio || "Mi negocio";
  const correo = perfil?.correo || "";
  const rif = perfil?.rif || "";

  const mensajeWa = encodeURIComponent(
    `Hola, deseo reportar un pago para la renovación de mi licencia de InventaVen.\n\nNegocio: ${negocio}\nCorreo/Cédula/RIF: ${correo || rif || "No indicado"}`
  );

  function copiarTelefono() {
    navigator.clipboard.writeText(telefono);
    toast.success("Número copiado al portapapeles.");
  }

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Renovación y Recarga de Licencia"
      descripcion="Reporta tu pago para mantener tu sistema activo e ininterrumpido."
      ancho="md"
      pie={
        <>
          <Boton variante="secundario" onClick={onCerrar}>
            Cerrar
          </Boton>
          <a
            href={`https://wa.me/58${telefono.slice(1)}?text=${mensajeWa}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <MessageCircle className="h-4 w-4" />
            Reportar por WhatsApp
          </a>
        </>
      }
    >
      <div className="space-y-4 text-slate-700">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--borde)] bg-[var(--superficie-2)] p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primario-suave)] text-[var(--primario-fuerte)]">
            <Phone className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500 font-medium">Número de contacto oficial (WhatsApp)</p>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="text-base font-bold text-slate-900">{telefonoFormateado}</p>
              <button
                type="button"
                onClick={copiarTelefono}
                className="rounded-lg border border-[var(--borde)] p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 transition"
                title="Copiar número"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs leading-relaxed text-amber-900 space-y-2">
          <p className="font-semibold uppercase tracking-wide flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-amber-700" />
            Instrucciones para la recarga:
          </p>
          <ol className="list-decimal pl-4 space-y-1.5 text-[11px]">
            <li>Realiza el pago correspondiente a tu recarga o renovación.</li>
            <li>Toma una <strong>captura de pantalla (comprobante)</strong> del pago realizado.</li>
            <li>Haz clic en el botón de WhatsApp abajo para enviar el reporte.</li>
            <li>Es obligatorio mencionar en el mensaje:
              <ul className="list-disc pl-4 mt-1 space-y-0.5 text-amber-800">
                <li>El <strong>nombre de tu negocio registrado</strong> (o correo de acceso).</li>
                <li>Tu número de <strong>cédula o RIF</strong>.</li>
              </ul>
            </li>
          </ol>
        </div>

        <p className="text-[11px] text-slate-500 text-center">
          Una vez verificado el pago por nuestro equipo, tus días de licencia se actualizarán de inmediato en el sistema.
        </p>
      </div>
    </Modal>
  );
}
