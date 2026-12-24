-- Local development only. These rows point at generated test panoramas, not real photos.
-- Real locations come from "npm run seed" and never enter the repository.
insert into public.locations (image_id, lat, lng, country_code, country, continent, captured_at) values
  ('fixture-001', 38.7139, -9.1394, 'PRT', 'Portugal', 'Europe', '2024-05-01T10:00:00Z'), -- Lisbon
  ('fixture-002', 69.6492, 18.9553, 'NOR', 'Norway', 'Europe', '2024-05-02T10:00:00Z'), -- Tromso
  ('fixture-003', 54.3520, 18.6466, 'POL', 'Poland', 'Europe', '2024-05-03T10:00:00Z'), -- Gdansk
  ('fixture-004', 46.0511, 14.5051, 'SVN', 'Slovenia', 'Europe', '2024-05-04T10:00:00Z'), -- Ljubljana
  ('fixture-005', 53.2707, -9.0568, 'IRL', 'Ireland', 'Europe', '2024-05-05T10:00:00Z'), -- Galway
  ('fixture-006', 58.3780, 26.7290, 'EST', 'Estonia', 'Europe', '2024-05-06T10:00:00Z'), -- Tartu
  ('fixture-007', -1.2864, 36.8172, 'KEN', 'Kenya', 'Africa', '2024-05-07T10:00:00Z'), -- Nairobi
  ('fixture-008', 5.5600, -0.2050, 'GHA', 'Ghana', 'Africa', '2024-05-08T10:00:00Z'), -- Accra
  ('fixture-009', -22.5609, 17.0658, 'NAM', 'Namibia', 'Africa', '2024-05-09T10:00:00Z'), -- Windhoek
  ('fixture-010', 34.0331, -5.0003, 'MAR', 'Morocco', 'Africa', '2024-05-10T10:00:00Z'), -- Fes
  ('fixture-011', 35.0116, 135.7681, 'JPN', 'Japan', 'Asia', '2024-05-11T10:00:00Z'), -- Kyoto
  ('fixture-012', 21.0285, 105.8542, 'VNM', 'Vietnam', 'Asia', '2024-05-12T10:00:00Z'), -- Hanoi
  ('fixture-013', 28.2096, 83.9856, 'NPL', 'Nepal', 'Asia', '2024-05-13T10:00:00Z'), -- Pokhara
  ('fixture-014', 31.9539, 35.9106, 'JOR', 'Jordan', 'Asia', '2024-05-14T10:00:00Z'), -- Amman
  ('fixture-015', 43.2389, 76.8897, 'KAZ', 'Kazakhstan', 'Asia', '2024-05-15T10:00:00Z'), -- Almaty
  ('fixture-016', 17.0732, -96.7266, 'MEX', 'Mexico', 'North America', '2024-05-16T10:00:00Z'), -- Oaxaca
  ('fixture-017', 44.6488, -63.5752, 'CAN', 'Canada', 'North America', '2024-05-17T10:00:00Z'), -- Halifax
  ('fixture-018', 35.6870, -105.9378, 'USA', 'United States of America', 'North America', '2024-05-18T10:00:00Z'), -- Santa Fe
  ('fixture-019', -33.0472, -71.6127, 'CHL', 'Chile', 'South America', '2024-05-19T10:00:00Z'), -- Valparaiso
  ('fixture-020', -2.9001, -79.0059, 'ECU', 'Ecuador', 'South America', '2024-05-20T10:00:00Z'), -- Cuenca
  ('fixture-021', -24.7821, -65.4232, 'ARG', 'Argentina', 'South America', '2024-05-21T10:00:00Z'), -- Salta
  ('fixture-022', -8.0089, -34.8553, 'BRA', 'Brazil', 'South America', '2024-05-22T10:00:00Z'), -- Olinda
  ('fixture-023', -42.8821, 147.3272, 'AUS', 'Australia', 'Oceania', '2024-05-23T10:00:00Z'), -- Hobart
  ('fixture-024', -41.2706, 173.2840, 'NZL', 'New Zealand', 'Oceania', '2024-05-24T10:00:00Z') -- Nelson
;
