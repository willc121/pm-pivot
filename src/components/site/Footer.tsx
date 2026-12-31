import DaysCredit from "./DaysCredit";

export default function Footer() {
  return (
    <footer className="footer caption">
      <p>© {new Date().getFullYear()} Will Chung</p>
      <p>
        Terrain rendered from{" "}
        <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">
          AWS Terrain Tiles
        </a>
        . GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
        <DaysCredit />
      </p>
    </footer>
  );
}
