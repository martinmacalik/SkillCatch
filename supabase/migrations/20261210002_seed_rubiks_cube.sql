-- Seed: fully populated "Rubik's Cube (3x3x3)" skill — reference content like Bouldering.
--   * attribute defs (what a user fills in when adding the skill to the profile)
--   * Learn page (published) with every block type: heading, text, callout,
--     checklist, flashcards, resource_list
--   * 7 levels with criteria (Level Up)
--   * progress checklist items grouped into sections (Progress)
-- Safe to re-run: does nothing if the skill already has a Learn page, levels
-- or progress items (so it never overwrites edits made in the app).
-- See docs/learning/30-search-a-rubikovka.md

DO $$
DECLARE
  v_skill uuid;
  v_page  uuid;
BEGIN
  SELECT id INTO v_skill FROM public.skill_nodes WHERE name = 'Rubik''s Cube (3x3x3)' LIMIT 1;
  IF v_skill IS NULL THEN
    RAISE NOTICE 'Rubik''s Cube (3x3x3) not found, skipping';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM public.skill_learning_pages WHERE skill_node_id = v_skill)
     OR EXISTS (SELECT 1 FROM public.skill_levels WHERE skill_node_id = v_skill)
     OR EXISTS (SELECT 1 FROM public.skill_progress_items WHERE skill_node_id = v_skill) THEN
    RAISE NOTICE 'Rubik''s Cube already has content, skipping';
    RETURN;
  END IF;

  /* ── attributes (profile) ─────────────────────────────────────────── */
  INSERT INTO public.skill_attribute_defs (skill_node_id, key, label, type, unit, required, enum_values, sort_order)
  VALUES
    (v_skill, 'single_pb',    'Best single',          'number', 's',     false, NULL, 0),
    (v_skill, 'ao5_pb',       'Best average of 5',    'number', 's',     false, NULL, 1),
    (v_skill, 'ao12_pb',      'Best average of 12',   'number', 's',     false, NULL, 2),
    (v_skill, 'method',       'Main method',          'enum',   NULL,    false,
       ARRAY['Beginner (layer by layer)', 'CFOP', 'Roux', 'ZZ', 'Petrus', 'Other'], 3),
    (v_skill, 'oll_known',    'OLL algorithms known', 'number', '/ 57',  false, NULL, 4),
    (v_skill, 'pll_known',    'PLL algorithms known', 'number', '/ 21',  false, NULL, 5),
    (v_skill, 'main_cube',    'Main cube',            'text',   NULL,    false, NULL, 6),
    (v_skill, 'cubing_since', 'Cubing for',           'number', 'years', false, NULL, 7),
    (v_skill, 'wca_id',       'WCA ID',               'text',   NULL,    false, NULL, 8),
    (v_skill, 'competitions', 'Official competitions','number', NULL,    false, NULL, 9)
  ON CONFLICT (skill_node_id, key) DO NOTHING;

  /* ── Learn page ───────────────────────────────────────────────────── */
  INSERT INTO public.skill_learning_pages (skill_node_id, status)
  VALUES (v_skill, 'published')
  RETURNING id INTO v_page;

  INSERT INTO public.skill_learning_blocks (page_id, type, content, sort_order)
  VALUES
    (v_page, 'text', jsonb_build_object('text',
      'The Rubik''s Cube is a 3x3x3 twisty puzzle with 43 quintillion possible positions, yet every one of them can be solved in 20 moves or fewer. You do not need to be good at maths: solving it is about learning a few patterns (called algorithms) and recognising when to use them. Most people learn their first full solve in a weekend, and with practice go below one minute within a few weeks.'), 1),

    (v_page, 'heading', '{"text": "How the cube works", "level": 2}', 2),
    (v_page, 'text', jsonb_build_object('text',
      'The centre pieces never move relative to each other, so each centre defines the colour of its face (white is opposite yellow, green opposite blue, red opposite orange). Around them are 8 corner pieces with three colours and 12 edge pieces with two colours. Solving the cube means putting every corner and edge in its place without breaking what you already solved.'), 3),
    (v_page, 'callout', jsonb_build_object('tone', 'tip', 'text',
      'Learn the notation first: R, L, U, D, F, B turn the right, left, up, down, front and back face clockwise. An apostrophe (R'') means counter-clockwise, a 2 (R2) means a half turn. Every tutorial and algorithm uses it.'), 4),

    (v_page, 'heading', '{"text": "What you need to start", "level": 2}', 5),
    (v_page, 'checklist', '{"items": [
      {"done": false, "text": "A magnetic speed cube (a cheap one is fine, avoid stiff original cubes)"},
      {"done": false, "text": "Learn the notation: R U L D F B, prime and double turns"},
      {"done": false, "text": "Know which colours are opposite each other"},
      {"done": false, "text": "A timer app such as csTimer to track your solves"},
      {"done": false, "text": "15 to 30 minutes a day for the first week"}
    ]}', 6),

    (v_page, 'heading', '{"text": "Beginner method: 7 steps", "level": 2}', 7),
    (v_page, 'checklist', '{"items": [
      {"done": false, "text": "1. White cross: four white edges matched with their side centres"},
      {"done": false, "text": "2. White corners: finish the first layer (R U R'' U'')"},
      {"done": false, "text": "3. Middle layer edges (U R U'' R'' U'' F'' U F and its mirror)"},
      {"done": false, "text": "4. Yellow cross on top (F R U R'' U'' F'')"},
      {"done": false, "text": "5. Match yellow edges with side centres (R U R'' U R U2 R'')"},
      {"done": false, "text": "6. Put yellow corners in place (U R U'' L'' U R'' U'' L)"},
      {"done": false, "text": "7. Twist yellow corners (repeat R'' D'' R D)"}
    ]}', 8),
    (v_page, 'callout', jsonb_build_object('tone', 'tip', 'text',
      'In step 7 the cube looks scrambled halfway through. That is normal: keep the same face in front, only turn the top layer between corners, and everything comes back together.'), 9),

    (v_page, 'heading', '{"text": "Getting faster", "level": 2}', 10),
    (v_page, 'text', jsonb_build_object('text',
      'Once you can solve it reliably, speed comes from three things: turning more efficiently (finger tricks instead of whole-hand turns), looking ahead to the next piece while you solve the current one, and replacing beginner steps with the CFOP method: Cross, F2L (first two layers together), OLL (orient the last layer) and PLL (permute the last layer). Start with 2-look OLL and 2-look PLL, which need only 16 algorithms, then grow from there.'), 11),
    (v_page, 'checklist', '{"items": [
      {"done": false, "text": "Do the cross on the bottom instead of the top"},
      {"done": false, "text": "Learn intuitive F2L (pair corner and edge together)"},
      {"done": false, "text": "Learn 2-look OLL (9 algorithms)"},
      {"done": false, "text": "Learn 2-look PLL (6 algorithms)"},
      {"done": false, "text": "Practise slow solves without pauses (look-ahead)"},
      {"done": false, "text": "Track your average of 5 and average of 12"}
    ]}', 12),

    (v_page, 'heading', '{"text": "Key concepts", "level": 2}', 13),
    (v_page, 'flashcards', '{"cards": [
      {"front": "What does R'' mean?", "back": "Turn the right face counter-clockwise (as if you were looking at that face)."},
      {"front": "Which colour is opposite white?", "back": "Yellow (on the standard colour scheme). Green is opposite blue, red opposite orange."},
      {"front": "What is an algorithm?", "back": "A fixed sequence of moves that changes a few pieces and leaves the rest of the cube intact."},
      {"front": "What does CFOP stand for?", "back": "Cross, F2L (First Two Layers), OLL (Orientation of the Last Layer), PLL (Permutation of the Last Layer)."},
      {"front": "What is an ao5?", "back": "Average of 5: of five solves, the best and worst are dropped and the middle three averaged. It is the official WCA format."},
      {"front": "What is look-ahead?", "back": "Finding the next pieces while you are still solving the current ones, so you never stop turning."},
      {"front": "What is God''s number?", "back": "20: every position of the 3x3x3 can be solved in 20 moves or fewer (half-turn metric)."},
      {"front": "What is the Sune?", "back": "R U R'' U R U2 R'', one of the most common last-layer algorithms."}
    ]}', 14),

    (v_page, 'heading', '{"text": "Common beginner mistakes", "level": 2}', 15),
    (v_page, 'text', jsonb_build_object('text',
      'The most common mistakes are memorising algorithms without knowing which state they are for, turning too fast and losing track of the cube, and holding the cube differently between moves of one algorithm. Slow down, keep the same face in front during an algorithm, and say the moves out loud while learning them.'), 16),
    (v_page, 'callout', jsonb_build_object('tone', 'tip', 'text',
      'If your cube pops or locks up, it is usually tension, not you. Adjust the tension or add a little cube lubricant before you blame your fingers.'), 17),

    (v_page, 'heading', '{"text": "Useful resources", "level": 2}', 18),
    (v_page, 'resource_list', '{"items": [
      {"url": "https://ruwix.com/the-rubiks-cube/how-to-solve-the-rubiks-cube-beginners-method/", "title": "Beginner method step by step", "description": "Illustrated guide to the layer-by-layer method"},
      {"url": "https://jperm.net/3x3/cfop", "title": "CFOP method guide", "description": "From beginner to sub-20 with J Perm"},
      {"url": "https://jperm.net/algs", "title": "Algorithm sheets", "description": "OLL, PLL and F2L algorithms with animations"},
      {"url": "https://cstimer.net/", "title": "csTimer", "description": "Free timer with scrambles and statistics"},
      {"url": "https://www.worldcubeassociation.org/competitions", "title": "WCA competitions", "description": "Find an official competition near you"}
    ]}', 19),

    (v_page, 'heading', '{"text": "Add this skill to your profile", "level": 2}', 20),
    (v_page, 'text', jsonb_build_object('text',
      'Once you have done your first solve, add the Rubik''s Cube to your SkillCatch profile. You can track your best single and averages, the method you use, how many OLL and PLL algorithms you know, your main cube and your WCA ID.'), 21);

  /* ── levels (Level Up) ────────────────────────────────────────────── */
  INSERT INTO public.skill_levels (skill_node_id, sort_order, name, description, criteria)
  VALUES
    (v_skill, 1, 'First Solve',
      'You can solve the cube from any scramble using a beginner method, even if you still need notes.',
      '[{"text": "Knows cube notation and colour scheme"}, {"text": "Can make the white cross"}, {"text": "Has solved the whole cube at least once"}]'),
    (v_skill, 2, 'Beginner',
      'You solve the cube reliably from memory with the layer-by-layer method.',
      '[{"text": "Solves without notes or videos"}, {"text": "Solves 5 cubes in a row without a mistake"}, {"text": "Average under 2 minutes"}]'),
    (v_skill, 3, 'Sub-60',
      'You are fluent with the beginner method and starting to move to CFOP.',
      '[{"text": "Average of 5 under 60 seconds"}, {"text": "Does the cross on the bottom"}, {"text": "Knows 2-look OLL and 2-look PLL (16 algorithms)"}]'),
    (v_skill, 4, 'Sub-30',
      'You use CFOP with intuitive F2L and turn with finger tricks.',
      '[{"text": "Average of 12 under 30 seconds"}, {"text": "Solves F2L intuitively, pairing corner and edge"}, {"text": "Knows all 21 PLL algorithms"}, {"text": "Uses finger tricks instead of regrips"}]'),
    (v_skill, 5, 'Sub-20',
      'You solve efficiently with look-ahead and a growing algorithm set.',
      '[{"text": "Average of 12 under 20 seconds"}, {"text": "Plans the cross during inspection (15 s)"}, {"text": "Knows at least 30 of 57 OLL algorithms"}, {"text": "Solves F2L with few pauses"}]'),
    (v_skill, 6, 'Sub-12',
      'You are a competitive speedcuber with full CFOP and strong look-ahead.',
      '[{"text": "Average of 12 under 12 seconds"}, {"text": "Knows full OLL and PLL"}, {"text": "Plans the cross and first pair in inspection"}, {"text": "Has competed at an official WCA competition"}]'),
    (v_skill, 7, 'Elite',
      'You solve at a national or world level and can teach advanced technique.',
      '[{"text": "Official average under 8 seconds"}, {"text": "Uses advanced sets such as COLL, ZBLL or VLS"}, {"text": "Has placed in a final at a WCA competition"}, {"text": "Can coach others through CFOP"}]');

  /* ── progress items (Progress) ────────────────────────────────────── */
  INSERT INTO public.skill_progress_items (skill_node_id, section, sort_order, text)
  SELECT v_skill, s.section, s.ord, s.txt
  FROM (VALUES
    ('First Steps', 1, 'Got a speed cube'),
    ('First Steps', 2, 'Learned R U L D F B notation'),
    ('First Steps', 3, 'Learned prime (R'') and double (R2) turns'),
    ('First Steps', 4, 'Know the colour scheme (opposite colours)'),
    ('First Steps', 5, 'Made the white cross'),
    ('First Steps', 6, 'Solved the first layer'),
    ('First Steps', 7, 'Solved the first two layers'),
    ('First Steps', 8, 'First full solve with help'),
    ('First Steps', 9, 'First full solve from memory'),

    ('Beginner Method', 1, 'White cross with matching side centres'),
    ('Beginner Method', 2, 'White corners (R U R'' U'')'),
    ('Beginner Method', 3, 'Middle layer edges, both directions'),
    ('Beginner Method', 4, 'Yellow cross (F R U R'' U'' F'')'),
    ('Beginner Method', 5, 'Yellow edges matched (Sune)'),
    ('Beginner Method', 6, 'Yellow corners in place'),
    ('Beginner Method', 7, 'Yellow corners twisted (R'' D'' R D)'),

    ('Time Milestones', 1, 'Solve under 3 minutes'),
    ('Time Milestones', 2, 'Solve under 2 minutes'),
    ('Time Milestones', 3, 'Solve under 1 minute'),
    ('Time Milestones', 4, 'Average of 5 under 60 seconds'),
    ('Time Milestones', 5, 'Single under 30 seconds'),
    ('Time Milestones', 6, 'Average of 12 under 30 seconds'),
    ('Time Milestones', 7, 'Single under 20 seconds'),
    ('Time Milestones', 8, 'Average of 12 under 20 seconds'),
    ('Time Milestones', 9, 'Single under 15 seconds'),
    ('Time Milestones', 10, 'Average of 12 under 15 seconds'),
    ('Time Milestones', 11, 'Single under 10 seconds'),
    ('Time Milestones', 12, 'Average of 12 under 10 seconds'),

    ('Cross', 1, 'Cross on the bottom'),
    ('Cross', 2, 'Cross in 8 moves or fewer'),
    ('Cross', 3, 'Plan the whole cross during inspection'),
    ('Cross', 4, 'Cross on any colour (colour neutral)'),
    ('Cross', 5, 'X-cross (cross + first pair) in inspection'),

    ('F2L', 1, 'Understand intuitive F2L (pair, then insert)'),
    ('F2L', 2, 'Basic insert cases (3 move inserts)'),
    ('F2L', 3, 'Pieces in the wrong slot'),
    ('F2L', 4, 'Edge flipped in the slot'),
    ('F2L', 5, 'Use empty slots to your advantage'),
    ('F2L', 6, 'Insert into back slots without rotating'),
    ('F2L', 7, 'All 41 F2L cases recognised'),
    ('F2L', 8, 'F2L without rotations most of the time'),

    ('OLL', 1, '2-look OLL: edge orientation (3 algs)'),
    ('OLL', 2, '2-look OLL: corner orientation (7 algs)'),
    ('OLL', 3, 'Sune and Anti-Sune'),
    ('OLL', 4, 'All T, P and L shapes'),
    ('OLL', 5, 'All dot cases'),
    ('OLL', 6, '30 of 57 OLL algorithms'),
    ('OLL', 7, 'Full OLL (57 algorithms)'),

    ('PLL', 1, '2-look PLL: corners (Aa, E or T)'),
    ('PLL', 2, '2-look PLL: edges (Ua, Ub, H, Z)'),
    ('PLL', 3, 'T-perm and Y-perm'),
    ('PLL', 4, 'J and R perms'),
    ('PLL', 5, 'G perms (all four)'),
    ('PLL', 6, 'Full PLL (21 algorithms)'),
    ('PLL', 7, 'PLL recognition from two sides'),
    ('PLL', 8, 'AUF prediction before the last move'),

    ('Finger Tricks', 1, 'Hold the cube in the home grip'),
    ('Finger Tricks', 2, 'U turns with the index finger'),
    ('Finger Tricks', 3, 'U'' with the left index finger'),
    ('Finger Tricks', 4, 'R and R'' with the wrist'),
    ('Finger Tricks', 5, 'D turns with the ring finger'),
    ('Finger Tricks', 6, 'M slices with the ring finger'),
    ('Finger Tricks', 7, 'Execute an algorithm without regrips'),
    ('Finger Tricks', 8, 'Triggers (R U R'' U'') at 5 turns per second'),

    ('Look-ahead', 1, 'Slow solves without stopping'),
    ('Look-ahead', 2, 'Find the next F2L pair during an insert'),
    ('Look-ahead', 3, 'Track pieces while turning'),
    ('Look-ahead', 4, 'Recognise OLL during the last pair'),
    ('Look-ahead', 5, 'Metronome practice'),

    ('Cube Setup', 1, 'Adjust tension on a magnetic cube'),
    ('Cube Setup', 2, 'Lubricate a cube'),
    ('Cube Setup', 3, 'Set magnet strength to your liking'),
    ('Cube Setup', 4, 'Clean and maintain your main cube'),
    ('Cube Setup', 5, 'Own a backup cube'),

    ('Training Habits', 1, 'Use a timer for every session'),
    ('Training Habits', 2, 'Track ao5 and ao12'),
    ('Training Habits', 3, 'Practise algorithms in isolation'),
    ('Training Habits', 4, 'Do 100 solves in one week'),
    ('Training Habits', 5, 'Do 1000 solves in total'),
    ('Training Habits', 6, 'Review your slowest step regularly'),
    ('Training Habits', 7, 'Watch a reconstruction of a fast solve'),
    ('Training Habits', 8, 'Practise inspection with 15 seconds'),

    ('Competition', 1, 'Know the WCA competition format'),
    ('Competition', 2, 'Use a stackmat timer'),
    ('Competition', 3, 'Register for a WCA competition'),
    ('Competition', 4, 'Compete for the first time'),
    ('Competition', 5, 'Get a WCA ID'),
    ('Competition', 6, 'Make the second round'),
    ('Competition', 7, 'Make a final'),
    ('Competition', 8, 'Win a medal'),

    ('Beyond 3x3', 1, 'Solve the 2x2x2'),
    ('Beyond 3x3', 2, 'Solve the 4x4x4 (reduction)'),
    ('Beyond 3x3', 3, 'Solve the 3x3 one-handed'),
    ('Beyond 3x3', 4, 'Solve the 3x3 blindfolded'),
    ('Beyond 3x3', 5, 'Try the Roux or ZZ method'),
    ('Beyond 3x3', 6, 'Fewest moves attempt under 40 moves'),

    ('SkillCatch Profile', 1, 'Add the skill to your profile'),
    ('SkillCatch Profile', 2, 'Fill in your best single and averages'),
    ('SkillCatch Profile', 3, 'Set your main method'),
    ('SkillCatch Profile', 4, 'Track practice time with the timer'),
    ('SkillCatch Profile', 5, 'Share a solve video'),
    ('SkillCatch Profile', 6, 'Help someone learn their first solve')
  ) AS s(section, ord, txt);
END $$;
