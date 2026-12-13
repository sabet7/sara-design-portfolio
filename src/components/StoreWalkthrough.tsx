"use client";

import { useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// STORE WALKTHROUGH. The 3D walkthrough of the Alterations by R.C. store,
// placed in a case study with <StoreWalkthrough /> in the MDX.
//
// The walkthrough itself is one self-contained HTML file in /public:
//   public/media/case-studies/alterations-rc-sst/3d-model.html
// It is shown in an iframe, so its 3D code and styles never touch the rest of
// the site (globals.css can't break it, and it can't break globals.css).
// "?embed" in the address tells that file it is inside a case study: it hides
// its own heading and intro and puts the notes under the model.
//
// The file tells this component how tall it is (a "store-walkthrough-height"
// message), so the frame grows to fit and never scrolls on its own.
// ---------------------------------------------------------------------------

const SRC = "/media/case-studies/alterations-rc-sst/3d-model.html?embed";
const START_HEIGHT = 660; // used until the walkthrough reports its real height (matches the model)

const CSS = `
.store-walkthrough {
  margin: 2rem 0;
}
.store-walkthrough iframe {
  display: block;
  width: 100%;
  border: 0;
  background: transparent;
  transition: height 0.2s ease;
}
`;

export default function StoreWalkthrough({ title = "3D walkthrough of the new store layout" }: { title?: string }) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState(START_HEIGHT);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      // Only listen to this component's own frame.
      if (e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { type?: string; height?: number };
      if (data?.type === "store-walkthrough-height" && typeof data.height === "number") {
        setHeight(Math.ceil(data.height));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div className="store-walkthrough">
      <style>{CSS}</style>
      <iframe
        ref={frameRef}
        src={SRC}
        title={title}
        loading="lazy"
        style={{ height }}
      />
    </div>
  );
}
