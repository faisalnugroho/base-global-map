
CREATE TABLE public.posts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view posts"
  ON public.posts FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create posts"
  ON public.posts FOR INSERT
  WITH CHECK (
    char_length(name) BETWEEN 1 AND 50
    AND char_length(message) BETWEEN 1 AND 240
    AND latitude BETWEEN -90 AND 90
    AND longitude BETWEEN -180 AND 180
  );

ALTER PUBLICATION supabase_realtime ADD TABLE public.posts;
ALTER TABLE public.posts REPLICA IDENTITY FULL;

CREATE INDEX posts_created_at_idx ON public.posts (created_at DESC);
