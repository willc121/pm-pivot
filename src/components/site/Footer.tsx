import { photo } from "@/content/photo";

export default function Footer() {
  return (
    <footer className="footer caption">
      <p>© {new Date().getFullYear()} Will Chung</p>
      <p>
        <a href={photo.source} target="_blank" rel="noreferrer">
          {photo.subject} photo
        </a>{" "}
        by {photo.by}. Terrain rendered from{" "}
        <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">
          AWS Terrain Tiles
        </a>
        . GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
      </p>
    </footer>
  );
}
