-- K43: hero menyimpan `image` sebagai {url, alt} seperti Signature; baris lama (string) memakai
-- headline sebagai alt.
UPDATE pages
SET data = jsonb_set(data, '{image}', jsonb_build_object('url', data->'image', 'alt', COALESCE(data->>'headline', ''))),
    updated_at = now(),
    updated_by = 'system'
WHERE page = 'home'
  AND section IN ('mainHero', 'bottomHero')
  AND jsonb_typeof(data->'image') = 'string';
