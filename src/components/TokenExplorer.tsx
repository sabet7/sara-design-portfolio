"use client";

import { useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// TOKEN EXPLORER. The click-through design token section of the Alterations by
// R.C. case study, placed with <TokenExplorer /> in the MDX.
//
// Like the store walkthrough, it is one self-contained HTML file in /public:
//   public/media/case-studies/alterations-rc-sst/tokens.html
// shown in an iframe, so its styles never touch the rest of the site.
// "?embed" tells the file it is inside a case study. The file reports its
// height ("token-explorer-height") so the frame fits it exactly.
//
// To change the tokens (or add the future set), edit the TOKENS object near
// the top of the script in that HTML file.
// ---------------------------------------------------------------------------

const SRC = "/media/case-studies/alterations-rc-sst/tokens.html?embed";
const START_HEIGHT = 680; // used until the explorer reports its real height

const CSS = `
.token-explorer {
  margin: 2rem 0;
}
.token-explorer iframe {
  display: block;
  width: 100%;
  border: 0;
  background: transparent;
}
`;

export default function TokenExplorer({ title = "Alterations by R.C. design tokens, interactive" }: { title?: string }) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState(START_HEIGHT);

  useEffect(() => {
    function onMessage(e: MessageEvent) {
      if (e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { type?: string; height?: number };
      if (data?.type === "token-explorer-height" && typeof data.height === "number") {
        setHeight(Math.ceil(data.height));
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <div className="token-explorer">
      <style>{CSS}</style>
      <iframe ref={frameRef} src={SRC} title={title} loading="lazy" style={{ height }} />
    </div>
  );
}
