import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import { autoTable } from "jspdf-autotable";

export function exportarExcelReporte(
  datos,
  nombreHoja = "Reporte",
  nombreArchivo = "reporte.xlsx",
  hojas = []
) {
  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(datos);
  XLSX.utils.book_append_sheet(workbook, worksheet, nombreHoja.slice(0, 31));
  hojas.forEach((hoja) => {
    if (!hoja?.datos?.length) return;
    const adicional = XLSX.utils.json_to_sheet(hoja.datos);
    XLSX.utils.book_append_sheet(workbook, adicional, hoja.nombre.slice(0, 31));
  });
  XLSX.writeFile(workbook, nombreArchivo);
}

export function exportarPdfReporte({
  titulo = "Reporte InventaVen",
  columnas = [],
  filas = [],
  nombreArchivo = "reporte.pdf",
  negocio = null,
  resumen = [],
  notas = [],
  orientacion = "portrait",
}) {
  const doc = new jsPDF({ orientation: orientacion, unit: "mm", format: "a4" });

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(titulo, 14, 20);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(`Generado: ${new Date().toLocaleString("es-VE")}`, 14, 26);

  let y = 32;
  if (negocio?.nombre) {
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`Negocio: ${negocio.nombre}`, 14, y);
    y += 5;
    if (negocio.rif) {
      doc.text(`RIF: ${negocio.rif}`, 14, y);
      y += 5;
    }
    if (negocio.direccion) {
      doc.text(`Dirección: ${String(negocio.direccion).slice(0, 120)}`, 14, y);
      y += 5;
    }
    if (negocio.zonaPostal) {
      doc.text(`Zona postal: ${negocio.zonaPostal}`, 14, y);
      y += 5;
    }
    y += 2;
  }

  if (resumen.length) {
    autoTable(doc, {
      startY: y,
      head: [["Indicador", "Valor"]],
      body: resumen,
      theme: "grid",
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: "bold" },
      styles: { fontSize: 9, cellPadding: 2.5 },
      columnStyles: { 0: { cellWidth: 80 } },
    });
    y = (doc.lastAutoTable?.finalY || y) + 6;
  }

  const inicioTabla = y;
  autoTable(doc, {
    startY: inicioTabla,
    head: [columnas],
    body: filas,
    theme: "grid",
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: "bold" },
    styles: { fontSize: 8, cellPadding: 2.5 },
  });

  let finalY = doc.lastAutoTable?.finalY || inicioTabla + 20;
  if (notas.length) {
    const ancho = doc.internal.pageSize.getWidth() - 28;
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    const lineas = [];
    notas.forEach((nota) => {
      const texto = `- ${nota}`;
      const partidas = doc.splitTextToSize(texto, ancho);
      lineas.push(...partidas);
    });
    const alto = lineas.length * 4.5 + 10;
    if (finalY + alto > doc.internal.pageSize.getHeight() - 14) {
      doc.addPage();
      finalY = 16;
    }
    doc.text("Notas para declaración / control fiscal", 14, finalY + 8);
    doc.setTextColor(71, 85, 105);
    doc.text(lineas, 14, finalY + 14);
  }

  doc.save(nombreArchivo);
}

export function exportarAnalisisExcel({
  resumen = [],
  facturas = [],
  productos = [],
  categorias = [],
  recargas = [],
  impresiones = [],
  nombreArchivo = "analisis.xlsx",
}) {
  const libro = XLSX.utils.book_new();

  const hojas = [
    { nombre: "Resumen", datos: resumen },
    { nombre: "Facturas", datos: facturas },
    { nombre: "Productos", datos: productos },
    { nombre: "Categorias", datos: categorias },
    { nombre: "Recargas", datos: recargas },
    { nombre: "Impresiones", datos: impresiones },
  ];

  hojas.forEach((hoja) => {
    if (!hoja.datos.length) return;
    const worksheet = XLSX.utils.json_to_sheet(hoja.datos);
    XLSX.utils.book_append_sheet(libro, worksheet, hoja.nombre.slice(0, 31));
  });

  XLSX.writeFile(libro, nombreArchivo);
}

export function exportarAnalisisPdf({
  titulo = "Análisis de ventas",
  subtitulo = "",
  resumen = [],
  columnas = [],
  filas = [],
  nombreArchivo = "analisis.pdf",
}) {
  const doc = new jsPDF({
    orientation: columnas.length > 6 ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(titulo, 14, 20);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  if (subtitulo) doc.text(subtitulo, 14, 26);
  doc.text(`Generado: ${new Date().toLocaleString()}`, 14, subtitulo ? 31 : 26);

  autoTable(doc, {
    startY: subtitulo ? 37 : 32,
    head: [["Indicador", "Valor"]],
    body: resumen,
    theme: "grid",
    headStyles: { fillColor: [5, 150, 105], textColor: [255, 255, 255], fontStyle: "bold" },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  if (columnas.length && filas.length) {
    const inicio = (doc.lastAutoTable?.finalY || 40) + 8;
    autoTable(doc, {
      startY: inicio,
      head: [columnas],
      body: filas,
      theme: "grid",
      headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontStyle: "bold" },
      styles: { fontSize: 7, cellPadding: 2 },
    });
  }

  doc.save(nombreArchivo);
}
