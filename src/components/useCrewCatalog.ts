import { useEffect, useState } from "react";

export type CrewCatalog = typeof import("../data/starshipCrew");

// The crew rules text is fetched only once the Starship page is opened.
export function useCrewCatalog() {
  const [catalog, setCatalog] = useState<CrewCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    import("../data/starshipCrew").then(setCatalog, () => setFailed(true));
  }, []);
  return { catalog, failed };
}
