-- Initial ISO country -> currency mapping for Arab League coverage.
-- Palestine is intentionally not seeded: there is no single national
-- currency in exclusive use; ILS, JOD and USD are all used in practice.
-- Add an explicit multi-currency country model before enabling Palestine.

insert into public.country_currency_map (country_code, currency_code)
values
  ('DZ','DZD'), ('BH','BHD'), ('KM','KMF'), ('DJ','DJF'),
  ('EG','EGP'), ('IQ','IQD'), ('JO','JOD'), ('KW','KWD'),
  ('LB','LBP'), ('LY','LYD'), ('MR','MRU'), ('MA','MAD'),
  ('OM','OMR'), ('QA','QAR'), ('SA','SAR'), ('SO','SOS'),
  ('SD','SDG'), ('SY','SYP'), ('TN','TND'), ('AE','AED'),
  ('YE','YER')
on conflict (country_code) do update
set currency_code = excluded.currency_code,
    updated_at = now();
