// VYORA — ATS-Friendly 1-Page LaTeX Resume Generator

import type { Profile, PortfolioProject } from '@/types/database';

const TEX_ESCAPES: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  '$': '\\$',
  '#': '\\#',
  '_': '\\_',
  '{': '\\{',
  '}': '\\}',
  '^': '\\textasciicircum{}',
  '~': '\\textasciitilde{}'
};

function texEsc(input: string): string {
  return String(input || '').replace(/[\\&%$#_{}^~]/g, ch => TEX_ESCAPES[ch] ?? ch);
}

function texUrl(raw: string): string {
  const cleaned = String(raw || '').trim().replace(/[\\\s{}%#]/g, '');
  if (!cleaned) return '';
  if (/^[a-zA-Z0-9_-]+$/.test(cleaned)) {
    return cleaned;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().replace(/[\\\s{}%#]/g, '');
    }
    return '';
  } catch {
    return '';
  }
}

export function generateAtsLatex(
  profile: Profile,
  projects: PortfolioProject[],
  dsaSolvedCount: number,
  completedSkills: string[]
): string {
  const skillsLine =
    completedSkills.length > 0
      ? completedSkills.map(s => texEsc(s.replace(/_/g, ' '))).join(', ')
      : 'C++, Python, Data Structures \\& Algorithms, SQL, Git/GitHub';

  const projectBlocks = projects
    .map(p => {
      const safeRepo = p.repo_url ? texUrl(p.repo_url) : '';
      return `
\\textbf{${texEsc(p.title)}} \\hfill \\textit{${texEsc(p.window_label || '2026--2027')}} \\\\
\\textit{Tech Stack: ${texEsc((p.tech_stack || []).join(', '))}} ${safeRepo ? `\\hfill \\href{${safeRepo}}{GitHub}` : ''}
\\begin{itemize}
  \\item ${texEsc(p.impact_summary || 'Engineered and documented end-to-end solution with clean architecture.')}
\\end{itemize}
`;
    })
    .join('\n');

  const safeGhUser = texUrl(profile.github_username || '');
  const headerParts = [
    texEsc(profile.college || 'B.Tech CS / AI&ML'),
    safeGhUser
      ? `\\href{https://github.com/${safeGhUser}}{github.com/${texEsc(profile.github_username)}}`
      : null,
    profile.handle ? `VYORA: /u/${texEsc(profile.handle)}` : null
  ].filter(Boolean);

  return `\\documentclass[letterpaper,11pt]{article}
\\usepackage[margin=0.6in]{geometry}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\setlist[itemize]{noitemsep, topsep=2pt}
\\pagestyle{empty}

\\begin{document}

\\begin{center}
  {\\LARGE \\textbf{${texEsc(profile.full_name || profile.handle)}}} \\\\[4pt]
  ${headerParts.join(' $\\cdot$ ')}
\\end{center}

\\section*{Education}
\\textbf{${texEsc(profile.college || 'University')}} \\hfill Expected ${profile.grad_year} \\\\
B.Tech in ${texEsc(profile.branch || 'Computer Science & AI/ML')} (Year ${profile.current_year})

\\section*{Technical Skills}
\\textbf{Core Skills:} ${skillsLine} \\\\
\\textbf{Problem Solving:} ${dsaSolvedCount}+ DSA problems solved (${profile.leetcode_username ? `LeetCode: ${texEsc(profile.leetcode_username)}` : 'C++ / Python'})

\\section*{Projects}
${projectBlocks || '% Add featured projects in VYORA Resume Builder to populate this section.'}

\\end{document}
`;
}
