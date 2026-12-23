import { useEffect, useRef, useState } from "react";
import type { Project } from "../core/model.ts";
import type { Picture } from "../core/render.ts";
import { decodeAssets, loadFonts } from "./files.ts";

const NONE: ReadonlyMap<string, Picture> = new Map();

/** The project's decoded screenshots; changes identity when fonts or pictures arrive. */
export function usePictures(project: Project): ReadonlyMap<string, Picture> {
  const [pictures, setPictures] = useState(NONE);
  const known = useRef(NONE);
  const { assets, scenes } = project;

  useEffect(() => {
    let active = true;
    void decodeAssets(assets, known.current).then((next) => {
      if (!active) return;
      known.current = next;
      setPictures(next);
    });
    return () => {
      active = false;
    };
  }, [assets]);

  useEffect(() => {
    let active = true;
    void loadFonts({ scenes } as Project).then(() => {
      if (active) setPictures((p) => new Map(p));
    });
    return () => {
      active = false;
    };
  }, [scenes]);

  return pictures;
}
