[out:json][timeout:24];
(
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)$"](48.350,17.549,48.397,17.625);
way["waterway"~"^(river|stream|canal)$"](48.350,17.549,48.397,17.625);
way["railway"="rail"](48.350,17.549,48.397,17.625);
way["leisure"~"^(park|sports_centre)$"](48.350,17.549,48.397,17.625);
way["landuse"~"^(recreation_ground|forest|meadow)$"](48.350,17.549,48.397,17.625);
way["natural"~"^(wood|water)$"](48.350,17.549,48.397,17.625);
);
out geom;
