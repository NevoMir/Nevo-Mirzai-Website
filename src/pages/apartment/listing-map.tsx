import "./listing-map.css";

interface ListingMapProps {
    latitude: number;
    longitude: number;
    label: string;
    expanded?: boolean;
    approximate?: boolean;
}

interface Point {
    x: number;
    y: number;
}

interface Basemap {
    west: number;
    east: number;
    north: number;
    south: number;
    width: number;
    height: number;
    file: string;
}

// The local MassGIS basemap uses a Boston-centered equirectangular projection.
const LOCAL: Basemap = {
    west: -71.178, east: -71.012, north: 42.427, south: 42.273,
    width: 1300, height: 1632, file: "boston-map.svg",
};
const REGIONAL: Basemap = {
    west: -71.302, east: -70.94, north: 42.478, south: 42.195,
    width: 1300, height: 1375, file: "greater-boston-map.webp",
};
const MIT = { latitude: 42.3616, longitude: -71.0906 };
const MAP_SOURCE = "Bureau of Geographic Information (MassGIS), Commonwealth of Massachusetts, Executive Office of Technology and Security Services";

function contains(map: Basemap, latitude: number, longitude: number, margin = 0) {
    return latitude >= map.south + margin && latitude <= map.north - margin
        && longitude >= map.west + margin && longitude <= map.east - margin;
}

function project(map: Basemap, latitude: number, longitude: number): Point {
    return {
        x: ((longitude - map.west) / (map.east - map.west)) * map.width,
        y: ((map.north - latitude) / (map.north - map.south)) * map.height,
    };
}

function mapLink(latitude: number, longitude: number) {
    return `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`;
}

export default function ListingMap({
    latitude,
    longitude,
    label,
    expanded = false,
    approximate = false,
}: ListingMapProps) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    const externalMap = mapLink(latitude, longitude);
    const map = contains(LOCAL, latitude, longitude, 0.012) ? LOCAL : REGIONAL;
    if (!contains(map, latitude, longitude)) {
        return expanded
            ? <a href={externalMap} target="_blank" rel="noreferrer">Open location map</a>
            : <span>Map available in details</span>;
    }

    const listing = project(map, latitude, longitude);
    const mit = project(map, MIT.latitude, MIT.longitude);
    const width = 640;
    const height = expanded ? 330 : 280;
    // A degree of longitude spans about 82.35 km at Boston's latitude.
    const perKilometer = map.width / ((map.east - map.west) * 82.35);
    const viewWidth = expanded
        ? Math.max(2.05 * perKilometer, Math.abs(listing.x - mit.x) * 1.5 + 70, (Math.abs(listing.y - mit.y) * 1.45 + 46) * width / height)
        : 2.32 * perKilometer;
    const scale = width / viewWidth;
    const center = expanded
        ? { x: (listing.x + mit.x) / 2, y: (listing.y + mit.y) / 2 }
        : listing;
    const mapX = width / 2 - center.x * scale;
    const mapY = height / 2 - center.y * scale;
    const pinX = (x: number) => mapX + x * scale;
    const pinY = (y: number) => mapY + y * scale;
    const mapLabel = `${approximate ? "Approximate location" : "Location"} for ${label}${expanded ? " and MIT CSAIL" : ""}`;
    const halfKilometer = 0.5 * perKilometer * scale;
    const mitLabelX = pinX(mit.x) < width * 0.72 ? 18 : -18;

    return (
        <figure className={`listing-map${expanded ? " listing-map--expanded" : ""}`}>
            <svg className="listing-map__image" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={mapLabel}>
                <image
                    href={`${import.meta.env.BASE_URL}apartment/${map.file}`}
                    x={mapX}
                    y={mapY}
                    width={map.width * scale}
                    height={map.height * scale}
                    preserveAspectRatio="none"
                />
                {expanded && (
                    <g className="listing-map__mit" transform={`translate(${pinX(mit.x)},${pinY(mit.y)})`} aria-hidden="true">
                        <circle r="10" fill="#2a5475" stroke="white" strokeWidth="3" />
                        <text x={mitLabelX} y="5" textAnchor={mitLabelX > 0 ? "start" : "end"}>MIT CSAIL</text>
                    </g>
                )}
                <g transform={`translate(${pinX(listing.x)},${pinY(listing.y)})`} aria-hidden="true">
                    {approximate && <circle r="24" fill="#b7293b" fillOpacity=".14" stroke="#b7293b" strokeOpacity=".64" strokeWidth="1.5" strokeDasharray="4 3" />}
                    <path d="M 0,1 C -4,-6 -15,-17 -15,-26 A 15,15 0 1,1 15,-26 C 15,-17 4,-6 0,1 Z" fill="#b7293b" stroke="white" strokeWidth="3" />
                    <circle cy="-25" r="4.5" fill="white" />
                </g>
                {expanded && (
                    <g className="listing-map__scale" aria-hidden="true" transform={`translate(18,${height - 18})`}>
                        <path d={`M0,-5 V0 H${halfKilometer} V-5`} fill="none" />
                        <text x={halfKilometer / 2} y="-10" textAnchor="middle">500 m</text>
                    </g>
                )}
            </svg>
            <figcaption className="listing-map__caption">
                {expanded ? (
                    <>
                        {approximate && <span className="listing-map__approximate">Approximate location</span>}
                        <a href="https://www.mass.gov/info-details/learn-about-massgis-data" target="_blank" rel="noreferrer" title={MAP_SOURCE}>
                            MassGIS, Commonwealth of Massachusetts EOTSS
                        </a>
                        <a href="https://api-v3.mbta.com/docs/swagger/index.html" target="_blank" rel="noreferrer">MBTA</a>
                        <a href={externalMap} target="_blank" rel="noreferrer">Open location map</a>
                    </>
                ) : <span title={MAP_SOURCE}>MassGIS and MBTA</span>}
            </figcaption>
        </figure>
    );
}
