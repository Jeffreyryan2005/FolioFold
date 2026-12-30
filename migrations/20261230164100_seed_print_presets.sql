-- Built-in print presets + initial reference published catalog
-- (Stored in a migration because Amplify Gen 3 deploy applies migrations/, never seed.sql)

insert into public.print_presets (slug, label, binding, sheet_width_mm, sheet_height_mm, paper_gsm, caliper_mm, bleed_mm, inner_margin_mm, outer_margin_mm, duplex_flip, ink_mode)
values
  ('a4-quarter-zine-8',     'A4 · 8-Page One-Sheet Zine (80 gsm)',     'quarter-zine',  297.00, 210.00, 80,  0.100, 2.00, 7.00,  7.00,  'single-sided', 'two-ink'),
  ('letter-quarter-zine-8', 'US Letter · 8-Page Zine (24 lb / 90 gsm)','quarter-zine', 279.40, 215.90, 90,  0.110, 2.00, 7.00,  7.00,  'single-sided', 'two-ink'),
  ('a4-saddle-12',          'A4 · 12-Page Saddle-Stitch (100 gsm)',    'saddle-stitch', 297.00, 210.00, 100, 0.125, 3.00, 11.00, 9.00,  'short-edge',   'two-ink'),
  ('a4-saddle-16-heavy',    'A4 · 16-Page Field Manual (135 gsm)',     'saddle-stitch', 297.00, 210.00, 135, 0.175, 3.00, 12.00, 10.00, 'short-edge',   'two-ink'),
  ('tabloid-accordion-8',   'Tabloid · 8-Panel Accordion (160 gsm)',   'accordion',     431.80, 279.40, 160, 0.210, 3.00, 8.00,  8.00,  'single-sided', 'mono')
on conflict (slug) do nothing;
