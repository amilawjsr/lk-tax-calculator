"use client";

import React, { useEffect, useState } from "react";
import { Download, FileText, Share2 } from "lucide-react";
import type { Report, ReportInput } from "./report";
import { Screen } from "./Place";
import { hasExamples } from "./stages";

/** Makes the PDF, shows its pages, and hands it over to save or send. */
export function ReportScreen({ input, onCosts, onClose }: { input: ReportInput; onCosts: () => void; onClose: () => void }) {
  const { d } = input;
  const r = d.report;
  // The figures as they were when the report was asked for
  const [asked] = useState(input);
  const [report, setReport] = useState<Report | null>(null);
  const [failed, setFailed] = useState(false);
  const [link, setLink] = useState("");
  useEffect(() => {
    let gone = false;
    let urls: string[] = [];
    const drop = () => urls.forEach((u) => URL.revokeObjectURL(u));
    import("./report")
      .then((m) => m.makeReport(asked))
      .then((made) => {
        const url = URL.createObjectURL(made.file);
        urls = [url, ...made.pages.map((p) => p.url)];
        if (gone) return drop();
        setLink(url);
        setReport(made);
      })
      .catch((e: unknown) => {
        console.error(e);
        if (!gone) setFailed(true);
      });
    return () => {
      gone = true;
      drop();
    };
  }, [asked]);
  const canShare = !!report && typeof navigator.canShare === "function" && navigator.canShare({ files: [report.file] });
  return (
    <Screen d={d} title={r.title} onClose={onClose}>
      <div className="mx-auto w-full max-w-6xl px-3">
        <div className="report-bar">
          {report ? (
            <>
              <a href={link} download={report.file.name} className="pill report-pill">
                <Download aria-hidden className="h-5 w-5" strokeWidth={2} /> {r.download}
              </a>
              <a href={link} target="_blank" rel="noopener" className="ghost-pill">
                <FileText aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {r.open}
              </a>
              {canShare && (
                // Closing the share sheet without sending is not a fault
                <button type="button" className="ghost-pill" onClick={() => navigator.share({ files: [report.file], title: r.title }).catch(() => {})}>
                  <Share2 aria-hidden className="h-5 w-5" strokeWidth={1.75} /> {r.send}
                </button>
              )}
              {hasExamples(asked.tuning) && (
                <button type="button" className="cursor-pointer text-left text-soft underline underline-offset-4" onClick={onCosts}>
                  {r.example}
                </button>
              )}
            </>
          ) : (
            <p role="status" className="py-2 text-lg">
              {failed ? r.failed : r.making}
            </p>
          )}
        </div>
        <ol className="report-pages">
          {(report?.pages ?? (failed ? [] : r.pages.map((title) => ({ title, url: "", over: 0 })))).map((p, i) => (
            <li key={p.title} data-over={p.over} style={{ "--i": i } as React.CSSProperties}>
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.url} alt={`${i + 1}. ${p.title}`} width={794} height={1123} className="report-page" />
              ) : (
                <div className="report-page" data-blank />
              )}
              <p className="mt-3 text-center text-soft">
                {i + 1}. {p.title}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </Screen>
  );
}
