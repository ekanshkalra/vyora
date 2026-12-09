// VYORA — ATS-Friendly 1-Page LaTeX Resume Generator

import type { Profile, PortfolioProject } from '@/types/database';

function texEsc(input: string): string {
  return String(input || '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/&/g, '\\&')
    .replace(/%/g, '\\%')
    .replace(/\$/g, '\\$')
    .replace(/#/g, '\\#')
    .replace(/_/g, '\\_')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}');
}

export function generateAtsLatex(
  profile: Profile,
  projects: PortfolioProject[],
  dsaSolvedCount: number,
  completedSkills: string[]
): string {
  const skillsLine = completedSkills.length > 0
    ? completedSkills.map(texEsc).join(', ')
    : 'C++, Python, Data Structures \\& Algorithms, SQL, Git/GitHub';

  const projectBlocks = projects.map(p => `
\\textbf{${texEsc(p.title)}} \\hfill \\textit{${texEsc(p.window_label || '2026--2027')}} \\\\
\\textit{Tech Stack: ${texEsc((p.tech_stack || []).join(', '))}} ${p.repo_url ? `\\hfill \\href{${p.repo_url}}{GitHub}` : ''}
\\begin{itemize}
  \\item ${texEsc(p.impact_summary || 'Engineered and documented end-to-end solution with clean architecture.')}
\\end{itemize}
`).join('\n');

  return `\\documentclass[letterpaper,11pt]{article}
\\usepackage[margin=0.6in]{geometry}
\\usepackage[hidelinks]{hyperref}
\\usepackage{enumitem}
\\setlist[itemize]{noitemsep, topsep=2pt}
\\pagestyle{empty}

\\begin{document}

\\begin{center}
  {\\LARGE \\textbf{${texEsc(profile.full_name || profile.handle)}}} \\\\[4pt]
  ${texEsc(profile.college || 'B.Tech CS / AI\\&ML')} $\\cdot$
  \\href{https://github.com/${texEsc(profile.github_username || '')}}{GitHub} $\\cdot$
  VYORA Proof-of-Work: /u/${texEsc(profile.handle)}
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
