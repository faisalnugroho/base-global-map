import { supabase } from "@/integrations/supabase/client";

export type Post = {
  id: string;
  name: string;
  message: string;
  latitude: number;
  longitude: number;
  createdAt: number;
  likes?: number;
};

type Row = {
  id: string;
  name: string;
  message: string;
  latitude: number;
  longitude: number;
  likes: number | null;
  created_at: string;
};

const rowToPost = (r: Row): Post => ({
  id: r.id,
  name: r.name,
  message: r.message,
  latitude: Number(r.latitude),
  longitude: Number(r.longitude),
  likes: r.likes ?? 0,
  createdAt: new Date(r.created_at).getTime(),
});

export async function fetchPosts(): Promise<Post[]> {
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) {
    console.error("fetchPosts error", error);
    return [];
  }
  return (data as Row[]).map(rowToPost);
}

export async function createPost(p: Omit<Post, "id" | "createdAt" | "likes">): Promise<Post | null> {
  const { data, error } = await supabase
    .from("posts")
    .insert({
      name: p.name,
      message: p.message,
      latitude: p.latitude,
      longitude: p.longitude,
    })
    .select()
    .single();
  if (error) {
    console.error("createPost error", error);
    return null;
  }
  return rowToPost(data as Row);
}

export function subscribeToPosts(onInsert: (post: Post) => void) {
  const channel = supabase
    .channel("public:posts")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "posts" },
      (payload) => onInsert(rowToPost(payload.new as Row))
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLon / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function timeAgo(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} minute${m > 1 ? "s" : ""} ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hour${h > 1 ? "s" : ""} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}
