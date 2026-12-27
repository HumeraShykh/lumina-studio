import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";


export async function textToPdf(title: string, body: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit as Parameters<typeof pdf.registerFontkit>[0]);
  const latin = await pdf.embedFont(
    await readFile(join(process.cwd(), "src/fonts/LiberationSans-Regular.ttf")),
  );
  const arabic = await pdf.embedFont(
    await readFile(join(process.cwd(), "src/fonts/NotoNaskhArabic-Regular.ttf")),
  );
  const pageSize: [number, number] = [595, 842];
  let page = pdf.addPage(pageSize);
  let y = 800;
  const margin = 48;
  const maxWidth = pageSize[0] - margin * 2;

  const draw = (text: string, size: number) => {
    const font = /[\u0600-\u06FF]/.test(text) ? arabic : latin;
    const lines = wrap(text, font, size, maxWidth);
    for (const line of lines) {
      if (y < 56) {
        page = pdf.addPage(pageSize);
        y = 800;
      }
      page.drawText(line, {
        x: margin,
        y,
        size,
        font,
        color: rgb(0.1, 0.11, 0.1),
      });
      y -= size + 6;
    }
  };

  draw(title, 16);
  y -= 8;
  for (const paragraph of body.split("\n")) {
    draw(paragraph || " ", 11);
  }
  return pdf.save();
}

function wrap(
  text: string,
  font: { widthOfTextAtSize: (text: string, size: number) => number },
  size: number,
  maxWidth: number,
): string[] {
  if (!text) return [""];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}
