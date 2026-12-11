import { memo, type CSSProperties, type ReactNode } from 'react';

import type { PptxDeck, PptxFill, PptxParagraph, PptxShape, PptxSlide, PptxText } from '@/vendor/files/pptx';

/**
 * One slide of a PowerPoint deck, drawn as the web's slide preview draws it (ensemblework/ensemble,
 * apps/hub-web/components/files/viewers/pptx-viewer.tsx: `SlideView` and the shapes, text and fills under it, at
 * the commit in src/vendor/SOURCE.json), for annotating slides on a tablet (file-annotate.tsx). Copied rather than
 * vendored: the web's file also holds its viewer, toolbar and slideshow. Here the web's Tailwind classes are inline
 * styles and a chart's placeholder shows its label without the web's icon. The deck comes from the vendored reader
 * (src/vendor/files/pptx.ts).
 */

export type Urls = Record<string, string>;

const SERIF = /times|georgia|cambria|garamond|palatino|book|baskerville|serif/i;

function fontStack(font: string | undefined): string {
  if (!font) return '"Helvetica Neue", Arial, sans-serif';
  return `"${font.replace(/"/g, "")}", ${SERIF.test(font) ? 'Georgia, "Times New Roman", serif' : '"Carlito", "Helvetica Neue", Arial, sans-serif'}`;
}

function fillStyle(fill: PptxFill | undefined, urls: Urls): CSSProperties {
  if (!fill) return {};
  if (fill.image && urls[fill.image]) return { backgroundImage: `url("${urls[fill.image]}")`, backgroundSize: "cover", backgroundPosition: "center" };
  if (fill.gradient) return { backgroundImage: fill.gradient };
  if (fill.color) return { backgroundColor: fill.color };
  return {};
}

function Paragraph({ paragraph }: { paragraph: PptxParagraph }) {
  const visible = paragraph.runs.some((run) => run.text);
  const size = paragraph.runs.find((run) => run.text)?.size ?? paragraph.emptySize;
  const style: CSSProperties = {
    margin: 0,
    marginTop: paragraph.spaceBefore,
    marginBottom: paragraph.spaceAfter,
    paddingLeft: paragraph.marginLeft,
    textIndent: paragraph.indent,
    textAlign: paragraph.align,
    lineHeight: paragraph.lineHeightPx ? `${paragraph.lineHeightPx}px` : (paragraph.lineHeight ?? 1.2),
    fontSize: size,
  };
  return (
    <p style={style}>
      {paragraph.bullet ? (
        <span
          style={{
            display: "inline-block",
            textIndent: 0,
            minWidth: paragraph.indent < 0 ? -paragraph.indent : undefined,
            marginRight: paragraph.indent < 0 ? 0 : "0.4em",
            color: paragraph.bullet.color,
            fontSize: paragraph.bullet.size,
            fontFamily: paragraph.bullet.font ? fontStack(paragraph.bullet.font) : undefined,
          }}
        >
          {paragraph.bullet.text}
        </span>
      ) : null}
      {visible
        ? paragraph.runs.map((run, index) =>
            run.lineBreak ? (
              <br key={index} />
            ) : (
              <span
                key={index}
                style={{
                  fontSize: run.size,
                  fontWeight: run.bold ? 700 : undefined,
                  fontStyle: run.italic ? "italic" : undefined,
                  textDecoration: [run.underline ? "underline" : "", run.strike ? "line-through" : ""].filter(Boolean).join(" ") || undefined,
                  color: run.color,
                  fontFamily: fontStack(run.font),
                }}
              >
                {run.text}
              </span>
            ),
          )
        : " "}
    </p>
  );
}

function TextBody({ text, fill }: { text: PptxText; fill?: boolean }) {
  return (
    <div
      style={{
        position: fill ? "absolute" : "relative",
        inset: fill ? 0 : undefined,
        height: fill ? undefined : "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: text.anchor === "middle" ? "center" : text.anchor === "bottom" ? "flex-end" : "flex-start",
        padding: `${text.insets.top}px ${text.insets.right}px ${text.insets.bottom}px ${text.insets.left}px`,
        whiteSpace: text.wrap ? "pre-wrap" : "pre",
        overflowWrap: "break-word",
        writingMode: text.vertical ? "vertical-rl" : undefined,
        transform: text.vertical === "vertical270" ? "rotate(180deg)" : undefined,
      }}
    >
      {text.paragraphs.map((paragraph, index) => (
        <Paragraph key={index} paragraph={paragraph} />
      ))}
    </div>
  );
}

function boxStyle(shape: PptxShape): CSSProperties {
  const { box } = shape;
  const transforms = [box.rotate ? `rotate(${box.rotate}deg)` : "", box.flipH ? "scaleX(-1)" : "", box.flipV ? "scaleY(-1)" : ""].filter(Boolean).join(" ");
  return { position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, ...(transforms ? { transform: transforms } : {}) };
}

function Shape({ shape, urls }: { shape: PptxShape; urls: Urls }) {
  switch (shape.kind) {
    case "shape": {
      const radius = shape.geometry === "ellipse" ? "50%" : shape.geometry === "roundRect" ? Math.min(shape.box.w, shape.box.h) * 0.1667 : undefined;
      // Flipped text would read backwards; only the shape itself flips.
      const style = { ...boxStyle(shape), transform: shape.box.rotate ? `rotate(${shape.box.rotate}deg)` : undefined };
      return (
        <div style={style}>
          <div style={{ position: "absolute", inset: 0, borderRadius: radius, ...fillStyle(shape.fill, urls), ...(shape.line ? { border: `${shape.line.width}px solid ${shape.line.color}` } : {}) }} />
          {shape.text ? <TextBody text={shape.text} fill /> : null}
        </div>
      );
    }
    case "image":
      return urls[shape.media] ? <img src={urls[shape.media]} alt="" draggable={false} style={{ ...boxStyle(shape), objectFit: "fill" }} /> : null;
    case "line": {
      const { w, h, flipH, flipV } = shape.box;
      return (
        <svg style={{ position: "absolute", left: shape.box.x, top: shape.box.y, width: Math.max(w, 1), height: Math.max(h, 1), overflow: "visible" }} aria-hidden>
          <line x1={flipH ? w : 0} y1={flipV ? h : 0} x2={flipH ? 0 : w} y2={flipV ? 0 : h} stroke={shape.color} strokeWidth={shape.width} />
        </svg>
      );
    }
    case "table":
      return (
        <div style={boxStyle(shape)}>
          <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
            <colgroup>
              {shape.columns.map((width, index) => (
                <col key={index} style={{ width }} />
              ))}
            </colgroup>
            <tbody>
              {shape.rows.map((row, rowIndex) => (
                <tr key={rowIndex} style={{ height: row.height }}>
                  {row.cells.map((cell, cellIndex) =>
                    cell.hidden ? null : (
                      <td
                        key={cellIndex}
                        colSpan={cell.colSpan}
                        rowSpan={cell.rowSpan}
                        style={{ padding: 0, border: "1px solid #c9c9c9", verticalAlign: "top", backgroundColor: cell.fill, fontWeight: shape.headerRow && rowIndex === 0 ? 700 : undefined }}
                      >
                        <TextBody text={cell.text} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "placeholder":
      return (
        <div
          style={{ ...boxStyle(shape), border: "2px dashed #b9b4ab", borderRadius: 8, background: "rgba(127,127,127,0.06)", color: "#6b655c", fontSize: 18, fontFamily: fontStack(undefined), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 8, textAlign: "center" }}
        >
          <span>{shape.label}</span>
        </div>
      );
  }
}

/** One slide at its own size, scaled into `width` pixels. `children` lie over it (the slide's ink). */
export const SlideView = memo(function SlideView({ deck, slide, urls, width, children }: { deck: PptxDeck; slide: PptxSlide; urls: Urls; width: number; children?: ReactNode }) {
  const scale = width / deck.width;
  return (
    <div style={{ position: "relative", overflow: "hidden", background: "#ffffff", width, height: deck.height * scale }} data-slide={slide.number}>
      <div style={{ position: "absolute", left: 0, top: 0, width: deck.width, height: deck.height, transform: `scale(${scale})`, transformOrigin: "0 0", ...fillStyle(slide.background, urls) }}>
        {slide.shapes.map((shape, index) => (
          <Shape key={index} shape={shape} urls={urls} />
        ))}
      </div>
      {children}
    </div>
  );
});
