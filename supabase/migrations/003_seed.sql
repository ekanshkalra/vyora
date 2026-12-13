-- VYORA — Progress, in motion.
-- Migration 003: Verified Resources, Official Tracks & India Opportunity Radar Seed (Idempotent)

-- 1. Verified Official Resources Catalog
INSERT INTO public.resources (slug, title, url, category, shelf, resource_type, priority, total_units, unit_label, description, is_public)
VALUES
  ('learncpp', 'LearnCpp.com (Modern C++)', 'https://www.learncpp.com/', 'C++ & Core CS', 'C++ Core', 'docs', 'high', 28, 'chapters', 'Comprehensive C++ guide covering pointers, references, OOP, memory, and STL.', TRUE),
  ('cherno-cpp', 'The Cherno · C++ Playlist', 'https://www.youtube.com/c/TheChernoProject/playlists', 'C++ & Core CS', 'C++ Video', 'youtube', 'high', 115, 'videos', 'Deep-dive C++ playlist on pointers, classes, memory layout, and modern C++.', TRUE),
  ('striver-sheet', 'Striver A2Z DSA Course Sheet', 'https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2/', 'DSA & Practice', 'DSA Sheet', 'course', 'high', 18, 'steps', 'Structured A-to-Z DSA progression tailored for Indian product-company interviews.', TRUE),
  ('striver-yt', 'take U forward · Striver YouTube', 'https://www.youtube.com/c/takeUforward/playlists', 'DSA & Practice', 'DSA Video', 'youtube', 'high', 120, 'videos', 'Video walkthroughs for recursion, two pointers, graphs, trees, and DP.', TRUE),
  ('neetcode', 'NeetCode Roadmap', 'https://neetcode.io/roadmap', 'DSA & Practice', 'Patterns', 'practice', 'high', 150, 'problems', 'Dependency tree of core coding interview patterns.', TRUE),
  ('leetcode', 'LeetCode', 'https://leetcode.com/', 'DSA & Practice', 'OJ', 'practice', 'high', 185, 'problems', 'Primary online judge for SDE internship OAs and technical interviews.', TRUE),
  ('visualgo', 'VisuAlgo', 'https://visualgo.net/', 'DSA & Practice', 'Visuals', 'docs', 'medium', 12, 'modules', 'Interactive animations for sorting, linked lists, trees, heaps, and graphs.', TRUE),
  ('github-skills', 'GitHub Skills', 'https://skills.github.com/', 'C++ & Core CS', 'Git', 'course', 'medium', 8, 'modules', 'Hands-on Git branches, PRs, commits, and collaboration inside GitHub.', TRUE),
  ('pro-git', 'Pro Git Book', 'https://git-scm.com/book', 'C++ & Core CS', 'Git', 'book', 'low', 10, 'chapters', 'Official free reference for Git internals and workflows.', TRUE),
  ('mdn-web', 'MDN Learn Web Development', 'https://developer.mozilla.org/en-US/docs/Learn_web_development', 'Web & Backend', 'Frontend', 'docs', 'medium', 10, 'modules', 'Authoritative HTML, CSS, JavaScript, and DOM reference.', TRUE),
  ('odin-foundations', 'The Odin Project · Foundations', 'https://www.theodinproject.com/paths/foundations', 'Web & Backend', 'Full-Stack', 'course', 'medium', 40, 'lessons', 'Project-first web foundations: Git, Flexbox, JS, and DOM projects.', TRUE),
  ('react-docs', 'React Official Docs', 'https://react.dev/learn', 'Web & Backend', 'Frontend', 'docs', 'high', 20, 'guides', 'Modern React: components, props, state, hooks, and UI architecture.', TRUE),
  ('sqlbolt', 'SQLBolt Interactive SQL', 'https://sqlbolt.com/', 'Web & Backend', 'Databases', 'practice', 'high', 18, 'lessons', 'Fast, browser-based interactive SQL queries, JOINs, and aggregations.', TRUE),
  ('fastapi-docs', 'FastAPI Official Tutorial', 'https://fastapi.tiangolo.com/', 'Web & Backend', 'Backend', 'docs', 'high', 20, 'sections', 'Production Python REST APIs for full-stack and ML model serving.', TRUE),
  ('cs50p', 'Harvard CS50P (Python)', 'https://cs50.harvard.edu/python/', 'Python & AI/ML', 'Python Core', 'course', 'high', 10, 'weeks', 'Python from zero: functions, exceptions, OOP, and unit tests.', TRUE),
  ('py-tutorial', 'Official Python 3 Tutorial', 'https://docs.python.org/3/tutorial/', 'Python & AI/ML', 'Python Core', 'docs', 'medium', 16, 'chapters', 'Official syntax, collections, modules, file I/O, and classes guide.', TRUE),
  ('nptel-pds', 'NPTEL · Python for Data Science (IIT Madras)', 'https://nptel.ac.in/courses/106106212', 'NPTEL & Courses', 'NPTEL', 'course', 'high', 4, 'weeks', 'Prof. Ragunathan Rengasamy · 4 weeks · 2 credits · Free to audit.', TRUE),
  ('kaggle-learn', 'Kaggle Learn', 'https://www.kaggle.com/learn', 'Python & AI/ML', 'Data', 'course', 'high', 8, 'courses', 'Hands-on Pandas, Data Cleaning, Intro to ML, and Feature Engineering.', TRUE),
  ('numpy-learn', 'NumPy Learning Hub', 'https://numpy.org/learn/', 'Python & AI/ML', 'Data', 'docs', 'medium', 10, 'guides', 'Vectorized arrays, broadcasting, and linear algebra foundations.', TRUE),
  ('google-mlcc', 'Google ML Crash Course', 'https://developers.google.com/machine-learning/crash-course', 'Python & AI/ML', 'ML Core', 'course', 'high', 12, 'modules', 'Regression, classification, overfitting, metrics, and neural nets.', TRUE),
  ('sklearn-tut', 'Scikit-learn Tutorials', 'https://scikit-learn.org/stable/tutorial/index.html', 'Python & AI/ML', 'ML Core', 'docs', 'high', 10, 'guides', 'Train/test split, pipelines, model selection, and evaluation.', TRUE),
  ('streamlit-docs', 'Streamlit Documentation', 'https://docs.streamlit.io/', 'Python & AI/ML', 'ML Apps', 'docs', 'medium', 10, 'guides', 'Turn ML models into interactive web apps in pure Python.', TRUE),
  ('hf-llm', 'Hugging Face LLM Course', 'https://huggingface.co/learn/llm-course/en/chapter1/1', 'Python & AI/ML', 'GenAI', 'course', 'medium', 12, 'chapters', 'Transformers, tokenizers, datasets, fine-tuning, and applied LLMs.', TRUE),
  ('fastai', 'fast.ai Practical Deep Learning', 'https://course.fast.ai/', 'Python & AI/ML', 'Deep Learning', 'course', 'medium', 9, 'lessons', 'Top-down PyTorch deep learning course built around real models.', TRUE)
ON CONFLICT (slug) DO NOTHING;

-- 2. Official VYORA Flagship Roadmap: SDE + AI/ML (C++ First)
WITH rm AS (
  INSERT INTO public.roadmaps (slug, title, description, track, is_official, is_public)
  VALUES (
    'vyora-sde-aiml-cpp',
    'SDE + AI/ML 12-Month Track (C++ First)',
    'Built for Indian CS/AI undergrads targeting top product internships: C++ DSA & Core CS paired with Python, ML, and deployed projects.',
    'sde_aiml',
    TRUE,
    TRUE
  )
  ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title
  RETURNING id
)
INSERT INTO public.roadmap_nodes (roadmap_id, month_index, phase, title, description, skill_tag, est_hours, sort_order, linked_resource_slugs)
SELECT rm.id, v.m, v.phase, v.title, v.descr, v.tag, v.hrs, v.ord, v.slugs
FROM rm, (VALUES
  (1, 'C++ Progression', 'C++ Basics: Variables, Loops, Functions, Arrays & Strings', 'Core syntax baseline (auto-skipped if already known during onboarding).', 'cpp_basics', 10.0, 1, ARRAY['learncpp', 'cherno-cpp']),
  (1, 'C++ Progression', 'Pointers, References & Memory Layout', 'Addresses, dereferencing, pointer arithmetic, const, stack vs heap.', 'cpp_pointers', 10.0, 2, ARRAY['learncpp', 'cherno-cpp']),
  (1, 'C++ Progression', 'Recursion & Call Stack Tracing', 'Base cases, recursive trees, and 15–20 C++ recursion exercises.', 'recursion', 8.0, 3, ARRAY['striver-yt', 'striver-sheet']),
  (2, 'C++ Progression', 'OOP & Modern C++ Design', 'Classes, constructors, encapsulation, inheritance, polymorphism + Library Manager.', 'cpp_oop', 16.0, 1, ARRAY['learncpp', 'cherno-cpp', 'github-skills']),
  (3, 'C++ Progression', 'C++ STL, Big-O & Git/GitHub', 'vector, map, unordered_map, set, priority_queue, complexity & Git workflow.', 'cpp_stl', 18.0, 1, ARRAY['striver-sheet', 'visualgo', 'github-skills', 'pro-git']),
  (4, 'SDE Foundation', 'Arrays, Strings, Hashing & Two Pointers', 'Sliding window, prefix sums, frequency maps, binary search on answer.', 'dsa_arrays', 22.0, 1, ARRAY['striver-sheet', 'neetcode', 'leetcode']),
  (5, 'SDE Foundation', 'Linked Lists, Stacks, Queues & Backtracking', 'Pointer rewiring, cycle detection, monotonic stack, subsets/permutations.', 'dsa_ll_stack', 22.0, 1, ARRAY['striver-yt', 'neetcode', 'visualgo']),
  (6, 'SDE Foundation', 'Trees, Heaps & Web Foundations', 'Binary trees, BSTs, priority queues + semantic HTML/CSS/JS portfolio.', 'dsa_trees_web', 24.0, 1, ARRAY['striver-sheet', 'mdn-web', 'odin-foundations']),
  (7, 'SDE Foundation', 'Graphs, SQL & REST Backend APIs', 'BFS/DFS, Dijkstra, SQL JOINs/indexes, FastAPI + Student Productivity API.', 'dsa_graphs_sql', 24.0, 1, ARRAY['striver-yt', 'sqlbolt', 'fastapi-docs', 'react-docs']),
  (8, 'AI/ML Foundation', 'Python Data Stack & NPTEL Data Science', 'Python core, NumPy, Pandas, Matplotlib + IIT Madras NPTEL course.', 'python_data', 22.0, 1, ARRAY['cs50p', 'py-tutorial', 'numpy-learn', 'kaggle-learn', 'nptel-pds']),
  (9, 'AI/ML Foundation', 'Maths & Classical Machine Learning', 'Stats, linear algebra intuition, regression, trees, validation & metrics.', 'ml_core', 22.0, 1, ARRAY['google-mlcc', 'sklearn-tut', 'kaggle-learn']),
  (10, 'AI/ML Foundation', 'ML App Deployment & Intro to LLMs', 'Scikit-learn pipelines, Streamlit/FastAPI deployment, Hugging Face LLMs.', 'ml_deploy', 22.0, 1, ARRAY['streamlit-docs', 'fastapi-docs', 'hf-llm', 'fastai']),
  (11, 'Internship Prep', 'Core CS (DBMS, OS, CN) & Portfolio Polish', 'ACID, threads/deadlocks, HTTP/TCP, hackathon or open-source PR.', 'core_cs', 24.0, 1, ARRAY['sqlbolt', 'github-skills']),
  (12, 'Internship Prep', 'Resume, Timed Mocks & India Applications', '1-page ATS resume, 45-min mock rounds, STAR behavioral prep & applications.', 'interview_prep', 20.0, 1, ARRAY['leetcode', 'neetcode'])
) AS v(m, phase, title, descr, tag, hrs, ord, slugs)
WHERE NOT EXISTS (
  SELECT 1 FROM public.roadmap_nodes rn
  WHERE rn.roadmap_id = rm.id
    AND rn.month_index = v.m
    AND rn.sort_order = v.ord
    AND rn.title = v.title
);

-- 3. India Eligibility-Filtered Opportunity Radar Seed
INSERT INTO public.opportunities (company, role_title, category, eligible_years, location, apply_url, is_india_eligible, is_verified, tags)
SELECT v.company, v.role_title, v.category, v.eligible_years, v.location, v.apply_url, v.is_india_eligible, v.is_verified, v.tags
FROM (VALUES
  ('IIT Madras (NPTEL)', 'Python for Data Science (4 Weeks · 2 Credits)', 'nptel', ARRAY[1, 2, 3, 4]::SMALLINT[], 'Online (India)', 'https://nptel.ac.in/courses/106106212', TRUE, TRUE, ARRAY['Python', 'Data Science', 'Free Audit']),
  ('Google', 'STEP / SWE Intern & Student Researcher (India)', 'internship', ARRAY[2, 3]::SMALLINT[], 'Bengaluru / Hyderabad / Gurgaon', 'https://careers.google.com/', TRUE, TRUE, ARRAY['SDE', 'AI/ML', 'DSA']),
  ('Microsoft', 'Software Engineering & Explore Internships (India)', 'internship', ARRAY[2, 3]::SMALLINT[], 'Hyderabad / Bengaluru / Noida', 'https://careers.microsoft.com/', TRUE, TRUE, ARRAY['SDE', 'C++', 'Pre-Final Year']),
  ('Amazon', 'University SDE Intern (India)', 'internship', ARRAY[3, 4]::SMALLINT[], 'Bengaluru / Hyderabad / Gurugram', 'https://www.amazon.jobs/', TRUE, TRUE, ARRAY['SDE', 'DSA', '6-Month']),
  ('Apple', 'Software & Applied AI Internships (India)', 'internship', ARRAY[3, 4]::SMALLINT[], 'Bengaluru / Hyderabad', 'https://jobs.apple.com/', TRUE, TRUE, ARRAY['Systems', 'AI/ML']),
  ('Google Summer of Code', 'Open Source Contributor Program', 'gsoc', ARRAY[1, 2, 3, 4]::SMALLINT[], 'Remote (Global)', 'https://summerofcode.withgoogle.com/', TRUE, TRUE, ARRAY['Open Source', 'Stipend', '1st Year Friendly'])
) AS v(company, role_title, category, eligible_years, location, apply_url, is_india_eligible, is_verified, tags)
WHERE NOT EXISTS (
  SELECT 1 FROM public.opportunities o
  WHERE o.company = v.company
    AND o.role_title = v.role_title
);
