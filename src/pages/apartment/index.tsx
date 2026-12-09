import * as Dialog from "@radix-ui/react-dialog";
import {
    ArrowDownRight, ArrowUpRight, BedDouble, Building2, CalendarDays, ChevronLeft, ChevronRight,
    Clock3, ExternalLink, House, ImageOff, MapPin, SlidersHorizontal, X,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";

import { usePageTitle } from "@/hooks/use-pagetitle";
import ListingMap from "./listing-map";
import rawListings from "./listings.json";
import "./apartment.css";

type ListingPhoto = { src: string; alt: string; kind?: string; credit?: string };
type Source = { label: string; url: string };
type Listing = {
    id: string;
    title: string;
    area: string;
    address?: string | null;
    type: string;
    category: string;
    furnished?: boolean | string | null;
    price: number;
    priceLabel?: string;
    priceBasis?: string | null;
    sixMonthRent?: number | null;
    sizeM2?: number | null;
    sizeBasis?: string | null;
    dateStatus: string;
    dateLabel?: string;
    stayOptions?: string[];
    availability: string;
    minStay?: string | null;
    fees?: string | null;
    utilities?: string | null;
    utilitiesIncluded?: boolean | null;
    commute: { min?: number | null; max?: number | null; mode?: string; label: string };
    location?: string | null;
    summary: string;
    caveats?: string | string[] | null;
    sourceUrl?: string | null;
    sources: Source[];
    photos: ListingPhoto[];
    coords: { lat: number; lng: number; precision: string };
    mapUrl?: string | null;
};

const listings: Listing[] = rawListings;
const money = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0,
});
const areaNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const budget = 1500;
const dateLabels: Record<string, string> = {
    "date-priced": "Priced for your dates",
    "full-window": "Full window advertised",
    "calendar-fits": "Calendar covers the stay",
    "on-request": "Dates to confirm",
    partial: "Partial stay",
    "mit-portal": "Check MIT vacancies",
    "ask-operator": "Ask the operator",
};
const fullDates = new Set(["date-priced", "full-window", "calendar-fits"]);
const stays = [
    { id: "any", label: "Any stay" },
    { id: "full", label: "April–September" },
    { id: "august", label: "April–August" },
    { id: "march-august", label: "March–August" },
    { id: "september", label: "September only" },
];

function staysFor(listing: Listing) {
    return listing.stayOptions ?? (fullDates.has(listing.dateStatus) ? ["full"] : []);
}

const datePenalty: Record<string, number> = {
    "date-priced": 0,
    "full-window": 7,
    "calendar-fits": 7,
    "on-request": 19,
    "mit-portal": 18,
    "ask-operator": 23,
    partial: 50,
};
const categories = [
    { id: "all", label: "All listings", icon: House },
    { id: "shared", label: "Rooms", icon: BedDouble },
    { id: "private", label: "Entire places", icon: Building2 },
    { id: "campus", label: "MIT housing", icon: CalendarDays },
];

function commuteMinutes(listing: Listing) {
    return listing.commute?.max ?? listing.commute?.min ?? 45;
}

function fitScore(listing: Listing) {
    const pricePenalty = listing.price < budget
        ? (listing.price - budget) / 85
        : 12 + Math.min(50, (listing.price - budget) / 46);
    const fit = staysFor(listing);
    const stayPenalty = fit.includes("full") ? (datePenalty[listing.dateStatus] ?? 18)
        : fit.includes("august") ? 10 : fit.includes("march-august") ? 14
            : fit.includes("september") ? 19 : (datePenalty[listing.dateStatus] ?? 24);
    return pricePenalty + stayPenalty
        + commuteMinutes(listing) * 0.45 + (listing.category === "shared" ? 1.5 : 0)
        + (listing.utilitiesIncluded === true ? 0 : 2);
}

const rankedListings = [...listings]
    .sort((first, second) => fitScore(first) - fitScore(second) || first.price - second.price);
const ranks = new Map(rankedListings.map((listing, index) => [listing.id, index + 1]));
function typeLabel(listing: Listing) {
    const labels: Record<string, string> = {
        "room": "Private room", "studio": "Studio", "1br": "1 bedroom", "2br": "2 bedrooms",
        "3br": "3 bedrooms", "multiple": "Room or studio",
    };
    return labels[listing.type.toLowerCase()] ?? listing.type;
}

function sizeLabel(listing: Listing) {
    return listing.sizeM2 == null ? "Area unpublished" : `${areaNumber.format(listing.sizeM2)} m²`;
}

function priceLabel(listing: Listing) {
    return listing.priceLabel
        ?.replace(/\s*(?:USD\s*)?(?:\/\s*(?:mo(?:nth)?\.?|month)|per month)\s*$/i, "")
        ?? money.format(listing.price);
}

function exactMap(listing: Listing) {
    return listing.coords.precision === "exact" || listing.coords.precision === "address";
}

function directions(listing: Listing) {
    const travelmode = listing.commute.mode === "walk" || listing.commute.mode === "walking" ? "walking"
        : listing.commute.mode === "bike" || listing.commute.mode === "cycling" ? "bicycling" : "transit";
    const query = new URLSearchParams({
        api: "1",
        origin: `${listing.coords.lat},${listing.coords.lng}`,
        destination: "MIT Stata Center, 32 Vassar Street, Cambridge MA",
        travelmode,
    });
    return `https://www.google.com/maps/dir/?${query}`;
}

function Photo({ photo, eager = false }: { photo?: ListingPhoto; eager?: boolean }) {
    const [failed, setFailed] = useState(false);
    if (failed || !photo?.src) {
        return <div className="apt-photo-fallback"><ImageOff size={22} aria-hidden="true" /> Photo on listing</div>;
    }
    return <img src={photo.src} alt={photo.alt} loading={eager ? "eager" : "lazy"}
        decoding="async" onError={() => setFailed(true)} />;
}

function Status({ listing, stay = "any" }: { listing: Listing; stay?: string }) {
    const fit = stay === "any" ? staysFor(listing) : [stay];
    const text = fit.includes("full") ? dateLabels[listing.dateStatus]
        : fit.includes("august") ? "April–August lead"
            : fit.includes("march-august") ? "March–August lead"
                : fit.includes("september") ? "September lead" : dateLabels[listing.dateStatus];
    return <span className={`apt-status apt-status--${listing.dateStatus}`}>
        <i aria-hidden="true" /> {text ?? listing.dateLabel ?? "Dates to confirm"}
    </span>;
}

function ListingCard({ listing, index, stay, select }: {
    listing: Listing;
    index: number;
    stay: string;
    select: (listing: Listing, button: HTMLButtonElement) => void;
}) {
    const rank = ranks.get(listing.id);
    const splitPricing = listing.dateStatus === "date-priced" && staysFor(listing).includes("full")
        && (stay === "august" || stay === "march-august");
    return (
        <article className="apt-card" aria-label={listing.title}>
            <div className={`apt-card-photo${listing.photos.length ? "" : " apt-card-photo--map"}`}>
                <Photo photo={listing.photos[0]} eager={index < 3} />
                <span className="apt-rank" aria-label={`Rank ${rank}`}>#{rank}</span>
                <div className="apt-card-map">
                    <ListingMap latitude={listing.coords.lat} longitude={listing.coords.lng}
                        label={listing.area} approximate={!exactMap(listing)} />
                </div>
            </div>
            <div className="apt-card-body">
                <div className="apt-card-line">
                    <span className="apt-area"><MapPin size={13} aria-hidden="true" /> {listing.area}</span>
                    <Status listing={listing} stay={stay} />
                </div>
                <h2>{listing.title}</h2>
                <div className="apt-card-facts">
                    <span>{typeLabel(listing)}</span><span>{sizeLabel(listing)}</span>
                    <span><Clock3 size={13} aria-hidden="true" /> {listing.commute.label}</span>
                </div>
                <div className="apt-card-bottom">
                    <div>
                        <p className="apt-price">{priceLabel(listing)} <span>/ mo</span></p>
                        <p className="apt-price-basis">{splitPricing ? "Full-stay quote, reprice shorter stay" : listing.utilitiesIncluded === true
                            ? "Utilities included" : listing.utilitiesIncluded === false
                                ? "Utilities extra" : "Confirm fees and utilities"}</p>
                    </div>
                    <button className="apt-card-open" type="button" aria-label={`View ${listing.title}`}
                        onClick={(event) => select(listing, event.currentTarget)}>
                        <ArrowUpRight size={19} aria-hidden="true" />
                    </button>
                </div>
            </div>
        </article>
    );
}

function Gallery({ listing }: { listing: Listing }) {
    const [index, setIndex] = useState(0);
    const count = listing.photos.length;
    const photo = listing.photos[index];
    return (
        <div className="apt-gallery">
            <div className="apt-gallery-photo">
                <Photo key={photo?.src} photo={photo} eager />
                {count > 1 && <>
                    <button type="button" className="apt-gallery-prev" aria-label="Previous photo"
                        onClick={() => setIndex((index + count - 1) % count)}><ChevronLeft aria-hidden="true" /></button>
                    <button type="button" className="apt-gallery-next" aria-label="Next photo"
                        onClick={() => setIndex((index + 1) % count)}><ChevronRight aria-hidden="true" /></button>
                    <span className="apt-gallery-count" aria-live="polite">{index + 1} / {count}</span>
                </>}
            </div>
            {photo && <p className="apt-photo-credit">{photo.alt}{photo.credit ? ` · ${photo.credit}` : ""}</p>}
            {count > 1 && <div className="apt-thumbnails" aria-label="Listing photos">
                {listing.photos.map((entry, item) => (
                    <button key={entry.src} type="button" aria-pressed={item === index}
                        aria-label={`Show photo ${item + 1}: ${entry.alt}`} onClick={() => setIndex(item)}>
                        <Photo photo={entry} />
                    </button>
                ))}
            </div>}
        </div>
    );
}

function ListingDetail({ listing, stay }: { listing: Listing; stay: string }) {
    const primaryUrl = listing.sourceUrl || listing.sources[0]?.url;
    const sixMonthExample = listing.sixMonthRent;
    const stayOptions = staysFor(listing);
    const splitStay = !stayOptions.includes("full") && stayOptions.includes("august");
    const splitPricing = listing.dateStatus === "date-priced" && stayOptions.includes("full")
        && (stay === "august" || stay === "march-august");
    const fiveMonthRent = listing.price * 5;
    const caveats = [listing.caveats].flat().filter(Boolean).join(" ");
    const facts = [
        { label: "Date coverage", value: listing.availability },
        { label: "Rental term", value: listing.minStay },
        { label: "Floor area", value: listing.sizeM2 == null ? "Unpublished" : [sizeLabel(listing), listing.sizeBasis].filter(Boolean).join(" · ") },
        { label: stayOptions.includes("march-august") && !stayOptions.includes("full") ? "March–August estimate" : "Six-month example", value: sixMonthExample == null ? null : money.format(sixMonthExample) },
        { label: "Five months at listed rate", value: splitStay ? money.format(fiveMonthRent) : null },
        { label: "Rent and utilities", value: [listing.priceBasis, listing.utilities].filter(Boolean).join(" ") },
        { label: "Fees and deposit", value: listing.fees },
        { label: "September budget at $1,500/mo average", value: splitStay && fiveMonthRent < budget * 6
            ? `${money.format(budget * 6 - fiveMonthRent)} before any unlisted costs` : null },
    ].filter((fact) => fact.value);
    return <>
        <div className="apt-dialog-heading">
            <p className="apt-area"><MapPin size={15} aria-hidden="true" /> {listing.area}</p>
            <Dialog.Title>{listing.title}</Dialog.Title>
            <Dialog.Description>{listing.address || listing.location || "Exact address available from the listing provider."}</Dialog.Description>
        </div>
        <div className="apt-dialog-scroll">
            <Gallery key={listing.id} listing={listing} />
            <div className="apt-detail-intro">
                <div><p className="apt-price">{priceLabel(listing)} <span>/ mo</span></p>
                    <p className="apt-price-basis">{typeLabel(listing)}</p></div>
                <Status listing={listing} stay={stay} />
            </div>
            {splitPricing && <p className="apt-price-basis">Price shown is for the full stay. Reprice the shorter stay with the provider.</p>}
            <p className="apt-detail-summary">{listing.summary}</p>
            <dl className="apt-details">
                {facts.map((fact) => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
            </dl>
            {caveats && <div className="apt-detail-caveat"><h3>What to confirm</h3><p>{caveats}</p></div>}
            <div className="apt-detail-location">
                <h3>Location & commute</h3>
                <p>{listing.commute.label} to CSAIL. {exactMap(listing)
                    ? "Pin based on the published address." : "Pin shows the approximate area."}</p>
                <ListingMap latitude={listing.coords.lat} longitude={listing.coords.lng} label={listing.area}
                    expanded approximate={!exactMap(listing)} />
            </div>
            <div className="apt-source-links">
                {listing.sources.filter((source) => source.url !== primaryUrl).map((source) =>
                    <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}
                        <ExternalLink size={13} aria-hidden="true" /></a>
                )}
            </div>
        </div>
        <div className="apt-dialog-actions">
            <a href={directions(listing)} target="_blank" rel="noreferrer" className="apt-secondary-action">
                <MapPin size={17} aria-hidden="true" /> Directions to CSAIL
            </a>
            {primaryUrl && <a href={primaryUrl} target="_blank" rel="noreferrer" className="apt-primary-action">
                Open original listing <ArrowUpRight size={18} aria-hidden="true" />
            </a>}
        </div>
    </>;
}

function ResearchNotes() {
    return <details className="apt-notes">
        <summary>Availability, costs and research sources <ChevronRight size={16} aria-hidden="true" /></summary>
        <div>
            <p>Ranking weighs fit for the April–September stay, the $1,500/month target and the commute to 32 Vassar Street.
                A dated quote, an advertised calendar and an owner-confirmed contract are different stages. If a lease ends August 31, use the September filter to find a separate booking. A March start adds a month of rent to the thesis stay.
                The budget filter uses the shown monthly amount. Check utilities, deposits, one-time costs and September checkout separately.</p>
            <p>MIT visitor spring self-selection closes February 11, 2027. Keep your appointment letter ready and check
                whether a spring license covers August and September. For private sublets, request written approval and a live tour before paying.</p>
            <p>Search the live inventory as listings change.
                {" "}<a href="https://www.mitoffcampus.com/" target="_blank" rel="noreferrer">MIT Off-Campus Housing</a>,
                {" "}<a href="https://graduatehousing.mit.edu/dates-and-deadlines/" target="_blank" rel="noreferrer">MIT Graduate Housing</a>,
                {" "}<a href="https://www.harvardhousingoffcampus.com/housing" target="_blank" rel="noreferrer">Harvard Off-Campus Housing</a>,
                {" "}<a href="https://offcampus.bu.edu/housing" target="_blank" rel="noreferrer">BU Off-Campus Housing</a>,
                {" "}<a href="https://www.sabbaticalhomes.com/rentals-exchanges/united-states/homes-to-rent--massachusetts--cambridge" target="_blank" rel="noreferrer">SabbaticalHomes</a>,
                {" "}<a href="https://www.furnishedfinder.com/housing/Cambridge/Massachusetts" target="_blank" rel="noreferrer">Furnished Finder</a>,
                {" "}<a href="https://junehomes.com/residences/boston-ma?movein=2027-04-01&moveout=2027-09-30&furnished=true" target="_blank" rel="noreferrer">June Homes</a>,
                {" "}<a href="https://www.spareroom.com/rooms-for-rent/ma/middlesex_county/cambridge" target="_blank" rel="noreferrer">SpareRoom</a>,
                {" "}<a href="https://www.roomies.com/rooms/cambridge-ma" target="_blank" rel="noreferrer">Roomies</a> and
                {" "}<a href="https://boston.craigslist.org/search/sub" target="_blank" rel="noreferrer">Craigslist</a>,
                {" "}<a href="https://www.airbnb.com/boston-ma/stays/monthly" target="_blank" rel="noreferrer">Airbnb monthly stays</a>,
                {" "}<a href="https://www.leasebreak.com/" target="_blank" rel="noreferrer">LeaseBreak</a> and
                {" "}<a href="https://www.reddit.com/r/bostonhousing/" target="_blank" rel="noreferrer">Boston Housing on Reddit</a>.
            </p>
        </div>
    </details>;
}

export default function Apartment() {
    usePageTitle("Boston housing");
    const [category, setCategory] = useState("all");
    const [onlyBudget, setOnlyBudget] = useState(false);
    const [stay, setStay] = useState("any");
    const [sort, setSort] = useState("fit");
    const [params, setParams] = useSearchParams();
    const trigger = useRef<HTMLButtonElement | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const selected = listings.find((listing) => listing.id === params.get("listing"));
    const matching = rankedListings.filter((listing) =>
        (category === "all" || listing.category === category)
        && (!onlyBudget || listing.price < budget)
        && (stay === "any" || staysFor(listing).includes(stay)),
    );
    if (sort === "price") matching.sort((first, second) => first.price - second.price);
    if (sort === "commute") matching.sort((first, second) => commuteMinutes(first) - commuteMinutes(second));
    const underBudget = listings.filter((listing) => listing.price < budget).length;

    function select(listing: Listing, button: HTMLButtonElement) {
        trigger.current = button;
        setParams((current) => {
            const next = new URLSearchParams(current);
            next.set("listing", listing.id);
            return next;
        }, { preventScrollReset: true });
    }

    function dismiss() {
        setParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("listing");
            return next;
        }, { replace: true, preventScrollReset: true });
    }

    return (
        <div className="apartment-page">
            <meta name="robots" content="noindex, nofollow" />
            <Link to="/" className="apt-back"><ChevronLeft size={15} aria-hidden="true" /> Personal site</Link>
            <header className="apt-hero">
                <div>
                    <p className="apt-hero-date"><CalendarDays size={16} aria-hidden="true" /> April 1 – September 30, 2027</p>
                    <h1 ref={heading} tabIndex={-1}>Boston housing</h1>
                    <p className="apt-hero-description">Furnished places near MIT CSAIL, including summer sublets and September stays.</p>
                </div>
                <div className="apt-budget">
                    <span className="apt-budget-label">Monthly target</span>
                    <strong>{money.format(budget)}</strong>
                    <button type="button" aria-pressed={onlyBudget} onClick={() => setOnlyBudget(!onlyBudget)}>
                        {onlyBudget ? "Show all prices" : `See ${underBudget} listed below target`}
                        <ArrowDownRight size={16} aria-hidden="true" />
                    </button>
                </div>
            </header>

            <section className="apt-results" aria-label="Housing listings">
                <div className="apt-filter-row">
                    <div className="apt-tabs" aria-label="Housing type">
                        {categories.map(({ id, label, icon: Icon }) =>
                            <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}>
                                <Icon size={16} aria-hidden="true" /> {label}
                            </button>
                        )}
                    </div>
                    <div className="apt-more-filters">
                        <label className="apt-sort">
                            <CalendarDays size={16} aria-hidden="true" />
                            <select aria-label="Filter by dates" value={stay} onChange={(event) => setStay(event.target.value)}>
                                {stays.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                            </select>
                        </label>
                        <label className="apt-sort">
                            <SlidersHorizontal size={16} aria-hidden="true" />
                            <select aria-label="Sort listings" value={sort} onChange={(event) => setSort(event.target.value)}>
                                <option value="fit">Best fit</option>
                                <option value="price">Lowest price</option>
                                <option value="commute">Shortest commute</option>
                            </select>
                        </label>
                    </div>
                </div>
                <div className="apt-results-info">
                    <p role="status">{matching.length} {matching.length === 1 ? "listing" : "listings"}{onlyBudget && " listed below $1,500"}</p>
                    <p>Checked December 9, 2026</p>
                </div>
                <div className="apt-grid">
                    {matching.map((listing, index) => <ListingCard key={listing.id} listing={listing} index={index} stay={stay} select={select} />)}
                </div>
                {!matching.length && <div className="apt-empty">
                    <House size={26} aria-hidden="true" />
                    <p>No listings match those filters.</p>
                    <button type="button" className="apt-secondary-action" onClick={() => {
                        setCategory("all"); setOnlyBudget(false); setStay("any");
                    }}>Clear filters</button>
                </div>}
            </section>

            <ResearchNotes />
            <Dialog.Root open={Boolean(selected)} onOpenChange={(open) => { if (!open) dismiss(); }}>
                {selected && <Dialog.Portal>
                    <Dialog.Overlay className="apt-overlay" />
                    <Dialog.Content className="apt-dialog" onCloseAutoFocus={(event) => {
                        event.preventDefault();
                        (trigger.current?.isConnected ? trigger.current : heading.current)?.focus();
                    }}>
                        <Dialog.Close className="apt-dialog-close" aria-label="Close listing"><X size={20} /></Dialog.Close>
                        <ListingDetail key={selected.id} listing={selected} stay={stay} />
                    </Dialog.Content>
                </Dialog.Portal>}
            </Dialog.Root>
        </div>
    );
}
