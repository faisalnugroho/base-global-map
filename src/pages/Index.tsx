import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";

import { ArrowLeft, Check, Clock, Copy, Filter, Globe, Heart, MapPin, Menu, Plus, RotateCcw, Search, Share2, X, ExternalLink, User, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { fetchPosts, createPost, subscribeToPosts, distanceKm, timeAgo, type Post } from "@/lib/storage";
import { blueIcon, purpleIcon, yellowIcon, pickedIcon } from "@/components/MapPin";

const TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type Step = "landing" | "choose" | "details" | "success" | "map";
type Filter = "all" | "latest" | "popular" | "nearby";

const MAP_BOUNDS = L.latLngBounds([[-85, -180], [85, 180]]);

const tileOptions: L.TileLayerOptions = {
  attribution: TILE_ATTR,
  subdomains: ["a", "b", "c"],
  maxZoom: 19,
  noWrap: true,
  updateWhenIdle: false,
  updateWhenZooming: false,
  keepBuffer: 4,
};

const markerIcons = [blueIcon, purpleIcon, yellowIcon];

function PickerMap({ onPick, bearing }: { onPick: (lat: number, lng: number) => void; bearing: number }) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const onPickRef = useRef(onPick);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    if (!elRef.current || mapRef.current) return;

    const map = L.map(elRef.current, {
      center: [-6.2, 106.816666],
      zoom: 15,
      minZoom: 2,
      maxZoom: 19,
      zoomControl: true,
      maxBounds: MAP_BOUNDS,
      maxBoundsViscosity: 0.75,
      inertia: true,
      inertiaDeceleration: 2600,
      wheelDebounceTime: 40,
      zoomSnap: 1,
      zoomDelta: 1,
      preferCanvas: false,
    });

    L.tileLayer(TILE_URL, tileOptions).addTo(map);
    mapRef.current = map;

    const syncCenter = () => {
      const center = map.getCenter();
      onPickRef.current(center.lat, center.lng);
    };

    map.on("moveend zoomend", syncCenter);
    requestAnimationFrame(() => {
      map.invalidateSize();
      syncCenter();
    });

    return () => {
      map.off("moveend zoomend", syncCenter);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  return (
    <div
      ref={elRef}
      className="h-full w-full"
      style={{ transform: `rotate(${bearing}deg)`, transition: "transform 0.3s ease" }}
    />
  );
}

function PostsMap({ posts, flyTarget, onSelect, bearing }: { posts: Post[]; flyTarget: [number, number] | null; onSelect: (post: Post) => void; bearing: number }) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!elRef.current || mapRef.current) return;

    const map = L.map(elRef.current, {
      center: [20, 0],
      zoom: 2,
      minZoom: 2,
      maxZoom: 19,
      maxBounds: MAP_BOUNDS,
      maxBoundsViscosity: 0.75,
      inertia: true,
      inertiaDeceleration: 2600,
      wheelDebounceTime: 40,
      zoomSnap: 1,
      zoomDelta: 1,
      preferCanvas: false,
    });

    L.tileLayer(TILE_URL, tileOptions).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    requestAnimationFrame(() => map.invalidateSize());

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    layer.clearLayers();
    posts.forEach((post, index) => {
      const popup = L.DomUtil.create("div");
      popup.className = "min-w-[200px]";
      const nameEl = L.DomUtil.create("div", "font-bold", popup);
      nameEl.textContent = post.name;
      const timeEl = L.DomUtil.create("div", "text-xs opacity-70", popup);
      timeEl.textContent = timeAgo(post.createdAt);
      const messageEl = L.DomUtil.create("div", "mt-2 text-sm", popup);
      messageEl.textContent = post.message;

      L.marker([post.latitude, post.longitude], { icon: markerIcons[index % markerIcons.length] })
        .bindPopup(popup)
        .on("click", () => onSelect(post))
        .addTo(layer);
    });
  }, [posts, onSelect]);

  useEffect(() => {
    if (flyTarget && mapRef.current) {
      mapRef.current.flyTo(flyTarget, Math.max(mapRef.current.getZoom(), 5), { duration: 1.2 });
    }
  }, [flyTarget]);

  return (
    <div
      ref={elRef}
      className="h-full w-full"
      style={{ transform: `rotate(${bearing}deg)`, transition: "transform 0.3s ease" }}
    />
  );
}

const Index = () => {
  const [step, setStep] = useState<Step>("landing");
  const [picked, setPicked] = useState<[number, number] | null>(null);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [activePost, setActivePost] = useState<Post | null>(null);
  const [flyTarget, setFlyTarget] = useState<[number, number] | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [bearing, setBearing] = useState(0);

  const handlePick = useCallback((lat: number, lng: number) => setPicked([lat, lng]), []);

  const [userLoc, setUserLoc] = useState<[number, number] | null>(null);

  useEffect(() => {
    fetchPosts().then(setPosts);
    const unsub = subscribeToPosts((post) => {
      setPosts((prev) => (prev.some((p) => p.id === post.id) ? prev : [post, ...prev]));
    });
    return unsub;
  }, []);

  const requestNearby = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error("Geolocation not supported");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLoc([pos.coords.latitude, pos.coords.longitude]);
        toast.success("Location detected — showing nearby");
      },
      () => toast.error("Could not get your location"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const visiblePosts = useMemo(() => {
    let list = [...posts];
    if (filter === "latest") list = list.sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
    if (filter === "popular") list = list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    if (filter === "nearby" && userLoc) {
      const me = { latitude: userLoc[0], longitude: userLoc[1] };
      list = list
        .map((p) => ({ p, d: distanceKm(me, p) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 30)
        .map((x) => x.p);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(p => p.name.toLowerCase().includes(q) || p.message.toLowerCase().includes(q));
    }
    return list;
  }, [posts, filter, search, userLoc]);

  const handleShare = async () => {
    if (!picked || !name.trim() || !message.trim()) {
      toast.error("Please fill in all fields");
      return;
    }
    const post = await createPost({ name: name.trim(), message: message.trim(), latitude: picked[0], longitude: picked[1] });
    if (!post) {
      toast.error("Failed to share. Please try again.");
      return;
    }
    setPosts((prev) => (prev.some((p) => p.id === post.id) ? prev : [post, ...prev]));
    setStep("success");
  };

  const reset = () => {
    setPicked(null);
    setName("");
    setMessage("");
  };

  // ---------- LANDING ----------
  if (step === "landing") {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center relative overflow-hidden px-6"
           style={{ background: "var(--gradient-bg)" }}>
        <div className="absolute inset-0 opacity-30 pointer-events-none"
             style={{ backgroundImage: "radial-gradient(circle at 50% 80%, hsl(217 91% 60% / 0.4), transparent 50%)" }} />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[700px] h-[700px] rounded-full opacity-20 blur-3xl"
             style={{ background: "radial-gradient(circle, hsl(217 91% 60%), transparent 70%)" }} />

        <div className="relative z-10 text-center max-w-xl">
          <h1 className="text-6xl md:text-7xl font-black tracking-tight mb-4">
            BASE <span className="text-gradient">GLOBAL MAP</span>
          </h1>
          <p className="text-muted-foreground text-lg mb-12">
            Share a message. Anywhere in the world.
          </p>
          <Button
            size="lg"
            onClick={() => setStep("choose")}
            className="btn-primary-gradient text-lg px-10 h-14 rounded-2xl font-semibold border-0"
          >
            <MapPin className="mr-2 h-5 w-5" /> MY LOCATION
          </Button>
          <div className="mt-16 text-sm text-muted-foreground flex items-center justify-center gap-2">
            Created by
            <span className="glass-panel px-3 py-1 rounded-full text-foreground">𝕏 @Zkfync</span>
          </div>
        </div>
      </div>
    );
  }

  // ---------- CHOOSE LOCATION ----------
  if (step === "choose") {
    return (
      <div className="h-screen w-screen relative">
        <PickerMap onPick={handlePick} bearing={bearing} />

        {/* Rotate control */}
        <div className="absolute right-4 top-24 z-[1000] flex flex-col gap-2">
          <button
            onClick={() => setBearing((b) => b - 30)}
            className="glass-panel rounded-xl w-10 h-10 flex items-center justify-center hover:bg-secondary"
            aria-label="Rotate left"
          >↺</button>
          <button
            onClick={() => setBearing(0)}
            className="glass-panel rounded-xl w-10 h-10 flex items-center justify-center hover:bg-secondary text-xs"
            aria-label="Reset rotation"
          >N</button>
          <button
            onClick={() => setBearing((b) => b + 30)}
            className="glass-panel rounded-xl w-10 h-10 flex items-center justify-center hover:bg-secondary"
            aria-label="Rotate right"
          >↻</button>
        </div>

        <div className="absolute left-1/2 top-1/2 z-[900] -translate-x-1/2 -translate-y-full pointer-events-none">
          <div className="relative">
            <div className="absolute left-1/2 top-full h-3 w-8 -translate-x-1/2 rounded-full bg-foreground/25 blur-sm" />
            <div dangerouslySetInnerHTML={{ __html: pickedIcon.options.html as string }} />
          </div>
        </div>

        <div className="absolute top-6 left-1/2 -translate-x-1/2 glass-panel px-6 py-3 rounded-2xl z-[1000] text-sm font-medium">
          Geser peta untuk memilih titik lokasi
        </div>

        <Button
          variant="ghost"
          onClick={() => setStep("landing")}
          className="absolute top-6 left-6 glass-panel rounded-xl z-[1000]"
        >
          <ArrowLeft className="h-4 w-4 mr-2" /> Back
        </Button>

        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-[1000] w-[90%] max-w-md">
          <Button
            disabled={!picked}
            onClick={() => setStep("details")}
            className="w-full btn-primary-gradient h-14 rounded-2xl text-lg font-semibold border-0 disabled:opacity-50"
          >
            <Lock className="mr-2 h-5 w-5" /> LOCK LOCATION
          </Button>
          {picked && (
            <div className="mt-3 text-center text-sm glass-panel py-2 rounded-xl">
              {picked[0].toFixed(6)}, {picked[1].toFixed(6)}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------- DETAILS ----------
  if (step === "details" && picked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--gradient-bg)" }}>
        <div className="glass-panel rounded-3xl p-8 w-full max-w-md">
          <button onClick={() => setStep("choose")} className="text-muted-foreground hover:text-foreground mb-4">
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2 text-success mb-6" style={{ color: "hsl(var(--success))" }}>
            <Lock className="h-4 w-4" /> <span className="font-semibold">Location Locked</span>
          </div>

          <label className="text-sm text-muted-foreground">Coordinates</label>
          <div className="flex items-center justify-between mt-1 mb-6 glass-panel rounded-xl px-4 py-3">
            <span className="font-mono text-sm">{picked[0].toFixed(6)}, {picked[1].toFixed(6)}</span>
            <button onClick={() => { navigator.clipboard.writeText(`${picked[0]}, ${picked[1]}`); toast.success("Copied"); }}>
              <Copy className="h-4 w-4 text-muted-foreground hover:text-foreground" />
            </button>
          </div>

          <label className="text-sm text-muted-foreground">Your Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 50))}
                 className="mt-1 mb-6 h-12 rounded-xl bg-input border-border" placeholder="Enter your name" />

          <div className="flex justify-between items-center">
            <label className="text-sm text-muted-foreground">Your Message <span className="opacity-60">(max. 240)</span></label>
            <span className="text-xs text-muted-foreground">{message.length}/240</span>
          </div>
          <Textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, 240))}
                    className="mt-1 mb-6 min-h-[100px] rounded-xl bg-input border-border resize-none"
                    placeholder="Share something about this place..." />

          <Button onClick={handleShare} className="w-full btn-primary-gradient h-14 rounded-2xl text-lg font-semibold border-0">
            <Share2 className="mr-2 h-5 w-5" /> SHARE
          </Button>
        </div>
      </div>
    );
  }

  // ---------- SUCCESS ----------
  if (step === "success") {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--gradient-bg)" }}>
        <div className="glass-panel rounded-3xl p-10 w-full max-w-md text-center">
          <div className="mx-auto w-20 h-20 rounded-full flex items-center justify-center mb-6"
               style={{ background: "hsl(var(--success))", boxShadow: "0 0 40px hsl(var(--success) / 0.5)" }}>
            <Check className="h-10 w-10 text-white" strokeWidth={3} />
          </div>
          <h2 className="text-2xl font-bold mb-3">Successfully shared!</h2>
          <p className="text-muted-foreground mb-8">Your location, name, and message have been saved.</p>

          <div className="space-y-3">
            <Button onClick={() => { setStep("map"); reset(); }} className="w-full btn-primary-gradient h-12 rounded-2xl border-0">
              VIEW ON MAP
            </Button>
            <Button onClick={() => { setStep("choose"); reset(); }} variant="outline" className="w-full h-12 rounded-2xl bg-transparent">
              SHARE ANOTHER
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- GLOBAL MAP ----------
  const filterListMap: Record<Filter, Post[]> = {
    all: posts,
    latest: [...posts].sort((a, b) => b.createdAt - a.createdAt).slice(0, 20),
    popular: [...posts].sort((a, b) => (b.likes || 0) - (a.likes || 0)),
    nearby: posts,
  };
  const sideList = filterListMap[filter];

  return (
    <div className="h-screen w-screen relative overflow-hidden" style={{ background: "var(--gradient-bg)" }}>
      {/* Full-screen Map */}
      <div className="absolute inset-0">
        <PostsMap posts={visiblePosts} flyTarget={flyTarget} onSelect={setActivePost} bearing={bearing} />
      </div>

      {/* Rotate control */}
      <div className="absolute right-4 top-20 z-[1100] flex flex-col gap-2">
        <button onClick={() => setBearing((b) => b - 30)} className="glass-panel rounded-xl w-10 h-10 flex items-center justify-center hover:bg-secondary" aria-label="Rotate left">↺</button>
        <button onClick={() => setBearing(0)} className="glass-panel rounded-xl w-10 h-10 flex items-center justify-center hover:bg-secondary text-xs" aria-label="Reset rotation">N</button>
        <button onClick={() => setBearing((b) => b + 30)} className="glass-panel rounded-xl w-10 h-10 flex items-center justify-center hover:bg-secondary" aria-label="Rotate right">↻</button>
      </div>

      {/* Sidebar toggle button */}
      <button
        onClick={() => setSidebarOpen((v) => !v)}
        className="absolute top-4 left-4 z-[1100] glass-panel rounded-2xl w-12 h-12 flex items-center justify-center hover:bg-secondary transition-all"
        aria-label="Toggle sidebar"
      >
        {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      {/* Floating Sidebar */}
      <aside
        className={`absolute top-4 left-4 bottom-4 w-72 glass-panel rounded-3xl p-6 pt-20 flex flex-col z-[1000] transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-[110%]"
        }`}
      >
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl btn-primary-gradient flex items-center justify-center">
            <MapPin className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="font-bold leading-tight">BASE</div>
            <div className="text-gradient font-bold leading-tight">GLOBAL MAP</div>
          </div>
        </div>

        <nav className="space-y-1">
          {[
            { id: "all", label: "All Locations", icon: Globe },
            { id: "latest", label: "Latest", icon: Clock },
            { id: "popular", label: "Popular", icon: Heart },
            { id: "nearby", label: "Nearby", icon: User },
          ].map((it) => {
            const Icon = it.icon;
            const active = filter === it.id;
            return (
              <button key={it.id} onClick={() => { const f = it.id as Filter; setFilter(f); if (f === "nearby" && !userLoc) requestNearby(); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all ${
                  active ? "btn-primary-gradient text-white" : "hover:bg-secondary text-muted-foreground hover:text-foreground"
                }`}>
                <Icon className="h-4 w-4" />
                <span className="font-medium text-sm">{it.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Filter results list */}
        <div className="mt-4 flex-1 overflow-y-auto pr-1 -mr-2 space-y-2">
          <div className="text-xs uppercase tracking-wider text-muted-foreground px-1 mb-2">
            {filter === "latest" ? "Recently shared" : filter === "popular" ? "Most liked" : "Locations"} ({sideList.length})
          </div>
          {sideList.length === 0 && (
            <div className="text-xs text-muted-foreground px-1">No locations yet.</div>
          )}
          {sideList.slice(0, 30).map((p) => (
            <button
              key={p.id}
              onClick={() => { setActivePost(p); setFlyTarget([p.latitude, p.longitude]); }}
              className="w-full text-left glass-panel rounded-xl px-3 py-2 hover:bg-secondary transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm truncate">{p.name}</span>
                <span className="text-[10px] text-muted-foreground flex-shrink-0">{timeAgo(p.createdAt)}</span>
              </div>
              <div className="text-xs text-muted-foreground truncate mt-0.5">{p.message}</div>
            </button>
          ))}
        </div>

        <Button onClick={() => { reset(); setStep("choose"); }} className="btn-primary-gradient h-12 rounded-2xl border-0 mt-4">
          <Plus className="h-4 w-4 mr-2" /> SHARE LOCATION
        </Button>

        <div className="mt-4 text-center text-xs text-muted-foreground">
          Created by
          <div className="mt-2 inline-block glass-panel px-3 py-1 rounded-full text-foreground">𝕏 @Zkfync</div>
        </div>
      </aside>

      {/* Floating top search */}
      <div className={`absolute top-4 right-4 z-[1000] flex gap-2 transition-all duration-300 ${sidebarOpen ? "left-[20rem]" : "left-20"}`}>
        <div className="flex-1 glass-panel rounded-2xl px-4 flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
                 placeholder="Search location..." className="flex-1 bg-transparent border-0 outline-none py-3 text-sm" />
        </div>
        <button className="glass-panel rounded-2xl px-4 hover:bg-secondary"><Filter className="h-4 w-4" /></button>
      </div>

        {/* Active post card */}
        {activePost && (
          <div className="absolute bottom-6 right-6 glass-panel rounded-2xl p-5 w-80 z-[1000] animate-in fade-in slide-in-from-bottom-4">
            <button onClick={() => setActivePost(null)} className="absolute top-3 right-3 text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <User className="h-5 w-5 text-muted-foreground" />
              </div>
              <div>
                <div className="font-bold">{activePost.name}</div>
                <div className="text-xs text-muted-foreground">{timeAgo(activePost.createdAt)}</div>
              </div>
            </div>
            <p className="text-sm mb-3">{activePost.message}</p>
            <div className="text-xs font-mono text-muted-foreground mb-3">
              {activePost.latitude.toFixed(6)}, {activePost.longitude.toFixed(6)}
            </div>
            <a href={`https://earth.google.com/web/@${activePost.latitude},${activePost.longitude},1000a`}
               target="_blank" rel="noreferrer"
               className="text-primary text-sm font-medium flex items-center gap-1 hover:underline">
              View in Google Earth <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {visiblePosts.length === 0 && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 glass-panel px-6 py-3 rounded-2xl text-sm text-muted-foreground z-[1000]">
            No locations yet — share the first one!
          </div>
        )}
      
    </div>
  );
};

export default Index;
