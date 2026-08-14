import React, { useState, useEffect } from "react";
import PdfReader from "@/components/canvas/pdf/PdfReader";

// Mounts the focused PDF reader when any PdfObject dispatches the open event.
// The canvas underneath is untouched, so pan/zoom are exactly preserved on close.
export default function PdfReaderHost({ objects, projectId, user, myRole, onAddObject }) {
  const [openReq, setOpenReq] = useState(null); // { id, page?, query? }

  useEffect(() => {
    const open = (e) => { if (e.detail?.objectId) setOpenReq({ id: e.detail.objectId, page: e.detail.page, query: e.detail.query }); };
    window.addEventListener("nexboard-open-pdf-reader", open);
    return () => window.removeEventListener("nexboard-open-pdf-reader", open);
  }, []);

  if (!openReq) return null;
  const pdfObjects = objects.filter(o => o.type === "pdf" && o.src);
  if (!pdfObjects.some(o => o.id === openReq.id)) return null;

  return (
    <PdfReader
      key={`${openReq.id}-${openReq.query || ""}-${openReq.page || ""}`}
      pdfObjects={pdfObjects}
      initialId={openReq.id}
      initialPage={openReq.page}
      searchQuery={openReq.query}
      projectId={projectId}
      user={user}
      myRole={myRole}
      onAddObject={onAddObject}
      onClose={() => setOpenReq(null)}
    />
  );
}