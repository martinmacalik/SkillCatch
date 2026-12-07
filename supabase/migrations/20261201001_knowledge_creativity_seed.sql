-- Skill tree: fill Knowledge + Creativity, fix the Recreational & Personal paths
--
--   1. Recreational & Personal: the root has path `recreational_personal`, but all 206
--      descendants live under `recreation_personal_skills.*`. parent_id is right, ltree
--      queries (path <@ root) found nothing. Re-root the descendants onto the root's path.
--   2. Creativity: drop the leftover test nodes (creativity.test = "Science" → Chemistry,
--      Physics). Nothing references them (checked user_skills, pages, time, assignments).
--   3. Knowledge: school subjects, split the way schools split them (Czech curriculum as
--      the backbone, but globally understandable). Everything in English; a language-
--      specific concept keeps its native name in parentheses, e.g.
--      "Listed Words (Vyjmenovaná slova)". Generic language skills carry the language
--      name ("German Grammar") so they stay readable in global search.
--   4. Creativity: creative disciplines that aren't in Recreational yet (Drawing, Painting,
--      Illustration, Origami, Music instruments, Fiction/Poetry writing already exist there).
--
-- path label = name before "(", lowercased, Czech diacritics stripped, non-alnum → "_";
-- slug = label with "-". New leaves get is_leaf = true; a node that gets children is
-- switched to is_leaf = false. Idempotent (ON CONFLICT (path) DO NOTHING).


-- ════════════════════════════════════════════════════════════════
-- 1. RECREATIONAL & PERSONAL — re-root descendants
-- ════════════════════════════════════════════════════════════════

UPDATE public.skill_nodes
   SET path = 'recreational_personal'::ltree || subpath(path, 1)
 WHERE path <@ 'recreation_personal_skills'::ltree;


-- ════════════════════════════════════════════════════════════════
-- 2. CREATIVITY — remove test nodes
-- ════════════════════════════════════════════════════════════════

DELETE FROM public.skill_nodes WHERE path <@ 'creativity.test'::ltree;


-- ════════════════════════════════════════════════════════════════
-- 3 + 4. SEED (parent path → child names). Parents must come before their children.
-- ════════════════════════════════════════════════════════════════

CREATE TEMP TABLE _skill_seed (ord serial, parent text NOT NULL, names text[] NOT NULL) ON COMMIT DROP;

INSERT INTO _skill_seed (parent, names) VALUES
-- ── KNOWLEDGE: subjects ─────────────────────────────────────────
('knowledge', ARRAY['Mathematics','Languages','Physics','Chemistry','Biology','Geography','History',
                    'Social Sciences','Computer Science','Arts & Culture','Study Skills']),

-- Mathematics
('knowledge.mathematics', ARRAY['Arithmetic','Algebra','Geometry','Functions','Statistics & Probability',
                                'Calculus','Logic & Sets']),
('knowledge.mathematics.arithmetic', ARRAY['Natural Numbers & Operations','Fractions','Decimals','Percentages',
  'Ratios & Proportions','Order of Operations','Mental Math','Divisibility & Prime Numbers','Integers & Negative Numbers']),
('knowledge.mathematics.algebra', ARRAY['Expressions & Polynomials','Linear Equations','Quadratic Equations',
  'Systems of Equations','Inequalities','Powers & Roots','Logarithms']),
('knowledge.mathematics.geometry', ARRAY['Plane Geometry','Solid Geometry','Pythagorean Theorem','Geometric Constructions',
  'Area & Volume','Trigonometry','Analytic Geometry','Vectors']),
('knowledge.mathematics.functions', ARRAY['Linear Functions','Quadratic Functions','Exponential & Logarithmic Functions',
  'Trigonometric Functions','Sequences & Series']),
('knowledge.mathematics.statistics_probability', ARRAY['Combinatorics','Probability','Descriptive Statistics','Data & Charts']),
('knowledge.mathematics.calculus', ARRAY['Limits','Derivatives','Integrals','Differential Equations']),
('knowledge.mathematics.logic_sets', ARRAY['Mathematical Logic','Set Theory','Mathematical Proofs','Complex Numbers']),

-- Languages
('knowledge.languages', ARRAY['Czech','English','German','French','Spanish','Italian','Russian','Latin',
                              'Chinese','Japanese']),
('knowledge.languages.czech', ARRAY['Listed Words (Vyjmenovaná slova)','I/Y Spelling (Psaní i/y)',
  'Capitalization (Velká písmena)','Word Formation (Stavba slova)','Morphology (Tvarosloví)','Syntax (Skladba)',
  'Punctuation (Interpunkce)','Phonetics (Zvuková stránka jazyka)','Composition & Style (Sloh)',
  'Czech Literature (Česká literatura)','Literary Theory (Literární teorie)']),
('knowledge.languages.english', ARRAY['English Vocabulary','English Grammar','English Tenses','Irregular Verbs',
  'Phrasal Verbs','English Pronunciation','English Reading','English Listening','English Speaking','English Writing',
  'English Exams (Cambridge, IELTS, TOEFL)','English Literature']),
('knowledge.languages.german', ARRAY['German Vocabulary','German Grammar','German Cases (Fälle)',
  'German Articles (der, die, das)','German Verb Conjugation','German Word Order','German Pronunciation',
  'German Speaking','German Writing','German Exams (Goethe-Zertifikat)']),
('knowledge.languages.french', ARRAY['French Vocabulary','French Grammar','French Verb Conjugation (Conjugaison)',
  'French Past Tenses (Passé composé, Imparfait)','French Subjunctive (Subjonctif)','French Pronunciation',
  'French Speaking','French Writing','French Exams (DELF, DALF)']),
('knowledge.languages.spanish', ARRAY['Spanish Vocabulary','Spanish Grammar','Spanish Verb Conjugation',
  'Ser vs. Estar','Spanish Subjunctive (Subjuntivo)','Spanish Pronunciation','Spanish Speaking','Spanish Writing',
  'Spanish Exams (DELE)']),
('knowledge.languages.italian', ARRAY['Italian Vocabulary','Italian Grammar','Italian Verb Conjugation',
  'Italian Speaking','Italian Exams (CILS, CELI)']),
('knowledge.languages.russian', ARRAY['Cyrillic Alphabet (Кириллица)','Russian Vocabulary','Russian Grammar',
  'Russian Cases (Падежи)','Russian Verb Aspects','Russian Speaking','Russian Exams (TORFL)']),
('knowledge.languages.latin', ARRAY['Latin Vocabulary','Latin Declensions','Latin Conjugations','Latin Translation',
  'Classical Latin Authors']),
('knowledge.languages.chinese', ARRAY['Pinyin & Tones','Chinese Characters (汉字 Hanzi)','Chinese Vocabulary',
  'Chinese Grammar','Chinese Speaking','Chinese Exams (HSK)']),
('knowledge.languages.japanese', ARRAY['Hiragana & Katakana (かな)','Kanji (漢字)','Japanese Vocabulary',
  'Japanese Grammar','Japanese Speaking','Japanese Exams (JLPT)']),

-- Physics
('knowledge.physics', ARRAY['Mechanics','Thermodynamics','Electricity & Magnetism','Waves & Optics',
                            'Modern Physics','Astrophysics']),
('knowledge.physics.mechanics', ARRAY['Kinematics','Newton''s Laws','Work, Energy & Power','Gravitation',
  'Rotational Motion','Fluid Mechanics']),
('knowledge.physics.thermodynamics', ARRAY['Temperature & Heat','Laws of Thermodynamics','Gas Laws','Phase Changes']),
('knowledge.physics.electricity_magnetism', ARRAY['Electric Charge & Field','Electric Circuits','Ohm''s Law',
  'Magnetism','Electromagnetic Induction','Alternating Current']),
('knowledge.physics.waves_optics', ARRAY['Oscillations','Mechanical Waves','Acoustics','Geometric Optics','Wave Optics']),
('knowledge.physics.modern_physics', ARRAY['Special Relativity','Quantum Physics','Atomic Physics','Nuclear Physics',
  'Particle Physics']),
('knowledge.physics.astrophysics', ARRAY['Solar System','Stars & Galaxies','Cosmology']),

-- Chemistry
('knowledge.chemistry', ARRAY['General Chemistry','Inorganic Chemistry','Organic Chemistry','Biochemistry',
                              'Physical Chemistry','Laboratory Work']),
('knowledge.chemistry.general_chemistry', ARRAY['Atomic Structure','Periodic Table','Chemical Bonding',
  'Chemical Nomenclature','Chemical Reactions','Stoichiometry','Solutions & Concentration']),
('knowledge.chemistry.inorganic_chemistry', ARRAY['Acids & Bases','Redox Reactions','Salts','Metals','Nonmetals']),
('knowledge.chemistry.organic_chemistry', ARRAY['Hydrocarbons','Functional Groups','Organic Reactions','Polymers']),
('knowledge.chemistry.biochemistry', ARRAY['Proteins','Carbohydrates','Lipids','Enzymes','Nucleic Acids','Metabolism']),
('knowledge.chemistry.physical_chemistry', ARRAY['Thermochemistry','Reaction Kinetics','Chemical Equilibrium',
  'Electrochemistry']),
('knowledge.chemistry.laboratory_work', ARRAY['Laboratory Safety','Laboratory Techniques','Chemical Calculations']),

-- Biology
('knowledge.biology', ARRAY['Cell Biology','Botany','Zoology','Human Biology','Genetics & Evolution','Ecology']),
('knowledge.biology.cell_biology', ARRAY['Cell Structure','Cell Division','Microbiology']),
('knowledge.biology.botany', ARRAY['Plant Anatomy','Plant Physiology','Plant Taxonomy','Mycology (Fungi)']),
('knowledge.biology.zoology', ARRAY['Invertebrates','Vertebrates','Animal Behavior (Ethology)']),
('knowledge.biology.human_biology', ARRAY['Human Anatomy','Human Physiology','Nutrition & Health','First Aid']),
('knowledge.biology.genetics_evolution', ARRAY['Mendelian Genetics','Molecular Genetics','Evolution']),
('knowledge.biology.ecology', ARRAY['Ecosystems','Biomes','Environmental Protection']),

-- Geography
('knowledge.geography', ARRAY['Physical Geography','Human Geography','Regional Geography','Cartography',
                              'World Facts']),
('knowledge.geography.physical_geography', ARRAY['Landforms (Geomorphology)','Climate & Weather','Hydrology',
  'Plate Tectonics','Soils','Biogeography']),
('knowledge.geography.human_geography', ARRAY['Population & Migration','Settlements & Urbanization',
  'Economic Geography','Political Geography','Cultural Geography']),
('knowledge.geography.regional_geography', ARRAY['Czech Republic','Europe','Asia','Africa','North America',
  'South America','Australia & Oceania','Polar Regions']),
('knowledge.geography.cartography', ARRAY['Map Reading','Orientation & Navigation','Map Projections','GIS']),
('knowledge.geography.world_facts', ARRAY['Countries & Capitals','Flags of the World','Rivers, Lakes & Mountains']),

-- History
('knowledge.history', ARRAY['Prehistory','Ancient History','Middle Ages','Early Modern Period','Modern History',
                            '20th Century','Czech History']),
('knowledge.history.prehistory', ARRAY['Stone Age','Bronze Age','Iron Age']),
('knowledge.history.ancient_history', ARRAY['Ancient Egypt','Mesopotamia','Ancient Greece','Ancient Rome',
  'Ancient China','Celts & Germanic Tribes']),
('knowledge.history.middle_ages', ARRAY['Byzantine Empire','Feudalism','Crusades','Islamic Golden Age',
  'Mongol Empire','Late Middle Ages']),
('knowledge.history.early_modern_period', ARRAY['Renaissance & Humanism','Age of Discovery','Reformation',
  'Thirty Years'' War','Absolutism','Enlightenment']),
('knowledge.history.modern_history', ARRAY['American Revolution','French Revolution','Napoleonic Era',
  'Industrial Revolution','Colonialism','Nationalism & Unification']),
('knowledge.history.20th_century', ARRAY['World War I','Interwar Period','World War II','Holocaust','Cold War',
  'Decolonization','European Integration']),
('knowledge.history.czech_history', ARRAY['Great Moravia','Přemyslid Dynasty','Charles IV & Luxembourg Dynasty',
  'Hussite Movement','Habsburg Era','Czech National Revival','First Czechoslovak Republic',
  'Protectorate & WWII','Communist Era (1948–1989)','Velvet Revolution & Modern Czechia']),

-- Social Sciences (civics / ZSV)
('knowledge.social_sciences', ARRAY['Psychology','Sociology','Political Science','Law','Economics',
                                    'Philosophy & Religion']),
('knowledge.social_sciences.psychology', ARRAY['General Psychology','Developmental Psychology','Social Psychology',
  'Personality Psychology','Cognitive Psychology']),
('knowledge.social_sciences.sociology', ARRAY['Society & Culture','Social Groups','Social Stratification',
  'Social Research Methods']),
('knowledge.social_sciences.political_science', ARRAY['Political Systems','Democracy & Elections',
  'Political Ideologies','International Relations','European Union']),
('knowledge.social_sciences.law', ARRAY['Constitutional Law','Civil Law','Criminal Law','Labour Law','Human Rights']),
('knowledge.social_sciences.economics', ARRAY['Microeconomics','Macroeconomics','Money & Banking',
  'Personal Finance','Financial Literacy']),
('knowledge.social_sciences.philosophy_religion', ARRAY['History of Philosophy','Ethics','Logic','Epistemology',
  'World Religions','Mythology']),

-- Computer Science (informatics)
('knowledge.computer_science', ARRAY['CS Fundamentals','Programming','Digital Literacy','Computer Systems']),
('knowledge.computer_science.cs_fundamentals', ARRAY['Algorithms','Data Structures','Computational Thinking',
  'Number Systems (Binary, Hex)','Boolean Logic']),
('knowledge.computer_science.programming', ARRAY['Programming Basics','Scratch','Python','JavaScript',
  'Object-Oriented Programming']),
('knowledge.computer_science.digital_literacy', ARRAY['Office Software','Spreadsheets','Internet Safety',
  'Information Literacy','Digital Citizenship']),
('knowledge.computer_science.computer_systems', ARRAY['Computer Hardware','Operating Systems','Computer Networks',
  'Databases','Cybersecurity Basics']),

-- Arts & Culture
('knowledge.arts_culture', ARRAY['Art History','Music History','World Literature']),
('knowledge.arts_culture.art_history', ARRAY['Ancient Art','Medieval Art','Renaissance Art','Baroque Art',
  'Modern Art','Contemporary Art','Architectural Styles']),
('knowledge.arts_culture.music_history', ARRAY['Medieval & Renaissance Music','Baroque Music','Classical Period Music',
  'Romantic Music','20th Century Music','History of Popular Music']),
('knowledge.arts_culture.world_literature', ARRAY['Ancient Literature','Medieval Literature','Renaissance Literature',
  'Romanticism','Realism','Modernism','Contemporary Literature']),

-- Study Skills
('knowledge.study_skills', ARRAY['Note-Taking','Memory Techniques','Speed Reading','Exam Preparation',
  'Critical Thinking','Research & Citation','Learning Strategies']),

-- ── CREATIVITY ─────────────────────────────────────────────────
('creativity', ARRAY['Creative Thinking','Visual Design','Photography','Film & Video','Animation','Digital Art',
                     'Fine Arts','Fashion & Textile Design','Spatial & Product Design','Creative Writing',
                     'Music Creation','Performing Arts']),
('creativity.creative_thinking', ARRAY['Brainstorming','Lateral Thinking','Design Thinking','Mind Mapping',
  'SCAMPER Method','Six Thinking Hats','Creative Problem Solving','Ideation & Concept Development','Divergent Thinking']),
('creativity.visual_design', ARRAY['Color Theory','Typography','Composition & Layout','Logo Design',
  'Branding & Visual Identity','Poster Design','Infographics','Calligraphy & Hand Lettering']),
('creativity.photography', ARRAY['Photo Composition','Photography Lighting','Portrait Photography',
  'Street Photography','Landscape Photography','Product Photography','Smartphone Photography','Film Photography',
  'Photo Editing & Retouching']),
('creativity.film_video', ARRAY['Filmmaking','Cinematography','Film Directing','Storyboarding','Video Storytelling',
  'Short-Form Video']),
('creativity.animation', ARRAY['2D Animation','3D Animation','Stop Motion','Motion Graphics','Character Animation',
  'Visual Effects (VFX)']),
('creativity.digital_art', ARRAY['Digital Painting','Pixel Art','Vector Illustration','Concept Art',
  'Character Design','3D Modeling','Digital Sculpting','Generative & AI Art']),
('creativity.fine_arts', ARRAY['Sculpture','Printmaking','Mixed Media','Collage','Street Art & Murals',
  'Installation Art']),
('creativity.fashion_textile_design', ARRAY['Fashion Design','Sewing & Pattern Making','Costume Design',
  'Upcycling & Clothing Customization','Textile Design']),
('creativity.spatial_product_design', ARRAY['Interior Design','Architectural Sketching','Landscape & Garden Design',
  'Set Design','Product Design']),
('creativity.creative_writing', ARRAY['Worldbuilding','Copywriting','Lyric Writing','Comic Writing',
  'Game Narrative Writing','Playwriting','Creative Nonfiction']),
('creativity.music_creation', ARRAY['Songwriting','Music Composition','Arranging','Sound Design','Beatmaking',
  'Film & Game Scoring']),
('creativity.performing_arts', ARRAY['Acting','Improvisation','Choreography','Stage Directing','Voice Acting',
  'Puppetry']);


DO $$
DECLARE
  r      record;
  n      text;
  lbl    text;
  pid    uuid;
  ppath  ltree;
BEGIN
  FOR r IN SELECT * FROM _skill_seed ORDER BY ord LOOP
    SELECT id, path INTO pid, ppath FROM public.skill_nodes WHERE path = r.parent::ltree;
    IF pid IS NULL THEN
      RAISE EXCEPTION 'skill seed: parent % not found', r.parent;
    END IF;

    UPDATE public.skill_nodes SET is_leaf = false WHERE id = pid AND is_leaf;

    FOREACH n IN ARRAY r.names LOOP
      lbl := trim(BOTH '_' FROM regexp_replace(
               translate(replace(lower(split_part(n, '(', 1)), '''', ''),
                         'áčďéěíňóřšťúůýž', 'acdeeinorstuuyz'),
               '[^a-z0-9]+', '_', 'g'));

      INSERT INTO public.skill_nodes (name, slug, parent_id, path, is_leaf, status)
      VALUES (n, replace(lbl, '_', '-'), pid, ppath || lbl::ltree, true, 'approved')
      ON CONFLICT (path) DO NOTHING;
    END LOOP;
  END LOOP;
END $$;
