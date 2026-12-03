export const resumeLinks = {
  interactiveResume: 'https://rzeczko.com',
  linkedIn: 'https://www.linkedin.com/in/gregory-rzeczko-3076b63/',
  github: 'https://github.com/grzeczko',
  stackOverflow: 'https://stackoverflow.com/users/2872366/gregory-r',
  musicBattleX: 'https://musicbattlex.com',
  theMusicHutch: 'https://themusichutch.com',
};

export const resumeData = {
  name: 'Gregory W. Rzeczko',
  contactRows: [
    [
      { text: 'East Nashville, Nashville, TN' },
      { text: 'Interactive Resume: Rzeczko.com', href: resumeLinks.interactiveResume },
      { text: 'LinkedIn: gregory-rzeczko-3076b63', href: resumeLinks.linkedIn },
    ],
    [
      { text: 'GitHub: github.com/grzeczko', href: resumeLinks.github },
      { text: 'Stack Overflow: stackoverflow.com/users/2872366/gregory-r', href: resumeLinks.stackOverflow },
    ],
  ],
  summary: 'Principal Software Architect & Engineer with 25+ years of experience designing and scaling enterprise platforms across cloud, AI, media, ecommerce, and high-traffic web systems. Expert in cloud-native architecture, distributed systems, secure application design, and AI integrations spanning AWS, Azure, GCP, React, Python, and OpenAI-powered services. Proven track record of leading end-to-end delivery—from technical strategy and architecture through implementation, deployment, optimization, and long-term support.',
  coreTechnologies: [
    {
      label: 'Cloud & Architecture',
      technologies: ['AWS', 'Azure', 'GCP', 'Docker', 'CI/CD', 'Distributed Systems', 'Microservices'],
    },
    {
      label: 'Frontend',
      technologies: ['React', 'Next.js', 'JavaScript (ES6+)', 'TypeScript', 'Angular', 'Vue', 'HTML5', 'CSS3', 'SASS', 'Tailwind'],
    },
    {
      label: 'Backend, Data & AI',
      technologies: ['Python', 'PHP (Laravel, Symfony)', 'Ruby on Rails', 'Node.js', 'C#', 'Java', 'OpenAI', 'Machine Learning', 'Data Science', 'Tableau'],
    },
    {
      label: 'CMS & Web Platforms',
      technologies: ['WordPress', 'Adobe Experience Manager (AEM)', 'Custom CMS Development', 'REST APIs', 'Ecommerce Platforms'],
    },
    {
      label: 'Security, Databases & Testing',
      technologies: ['OAuth 2.0', 'OIDC', 'Azure AD', 'AWS Cognito', 'Secure API Design', 'MySQL', 'PostgreSQL', 'SQL Server', 'MongoDB', 'Doctrine', 'Eloquent', 'Git', 'Docker', 'PHPUnit', 'Jest'],
    },
  ],
  professionalExperience: [
    {
      company: 'Deloitte',
      location: 'Nashville, TN',
      title: 'Senior Software Architect',
      website: 'www.deloitte.com',
      dates: 'Apr 2023 – Present',
      bullets: [
        'Led architecture and development of enterprise-grade web and AI-enabled platforms, building scalable systems from the ground up using AWS, Azure, React, Python, and OpenAI services.',
        'Designed and implemented secure authentication and authorization frameworks using OAuth 2.0 / OIDC, integrating Azure AD and AWS Cognito across internal applications, VPN-secured environments, MCP servers, and distributed systems.',
        'Architected and deployed Model Context Protocol (MCP) servers, enabling secure, scalable AI-driven workflows and seamless integration with internal tools and enterprise applications.',
        'Conducted end-to-end validation and observability using MCP Inspector, ensuring protocol compliance, reliability, and performance of AI-enabled systems.',
        'Refactored and enhanced Tableau dashboards, improving performance, maintainability, and usability across analytics platforms.',
        'Built internal automation tools that reduced manual workflows and improved delivery efficiency across teams.',
        'Owned the full software development lifecycle, including architecture, design, implementation, testing, deployment, and post-production optimization.',
        'Implemented robust unit and integration testing strategies, improving system reliability and long-term maintainability.',
        'Designed scalable and cost-efficient cloud architectures, optimizing performance while controlling infrastructure costs.',
        'Authored comprehensive technical documentation to support onboarding, cross-team collaboration, and long-term system support.',
      ],
    },
    {
      company: 'Music Battle X (MBX) / The Music Hutch',
      location: 'Nashville, TN',
      title: 'Senior Software Architect / Founder / Creative Director',
      website: 'www.musicbattlex.com • www.themusichutch.com',
      dates: 'Aug 2025 - Present',
      bullets: [
        'Architected and developed MusicBattleX.com, a full-stack music competition and battle platform powered by TheMusicHutch.com, originally launched in 2006.',
        'Led front-end architecture and development using React, JavaScript ES6+, Tailwind CSS, and responsive mobile-first design principles.',
        'Designed and implemented backend systems using Laravel, PHP, MySQL, REST APIs, authentication systems, voting systems, push notifications, and scalable content workflows.',
        'Developed cross-platform mobile applications for iOS and Android using Capacitor.',
        'Implemented cloud deployment pipelines, CI/CD workflows, DevOps automation, environment management, and production deployment strategies.',
        'Directed full QA testing efforts across desktop and mobile platforms, including user flows, battle systems, authentication, notifications, and media workflows.',
        'Worked closely with designers to implement Figma-based UI/UX designs with pixel-accurate frontend implementation.',
        'Served as Creative Director across the MBX ecosystem, overseeing branding, user experience, marketing direction, and product strategy.',
        'Collaborated with videographers, music producers, sound engineers, and creative teams to deliver high-quality multimedia experiences and promotional campaigns.',
        'Managed social media strategy, digital marketing campaigns, platform growth initiatives, and user engagement.',
        'Oversaw the full software development lifecycle from concept and architecture through launch, optimization, scaling, and ongoing feature development.',
      ],
    },
    {
      company: 'The Madison Square Garden Company',
      location: 'New York, NY',
      title: 'Lead Engineer',
      website: 'www.msg.com',
      dates: 'Apr 2019 – Apr 2022',
      bullets: [
        'Led full-stack engineering for MSG.com, a high-traffic WordPress-based consumer platform supporting Madison Square Garden\'s digital content and experiences.',
        'Developed and maintained WordPress and PHP backend functionality integrated with React-based frontend applications, MySQL, AWS services, and content workflows.',
        'Introduced PHPUnit testing with Docker, establishing repeatable, containerized testing workflows for PHP and WordPress development.',
        'Refactored backend systems to Doctrine ORM, improving code quality, maintainability, and testability using TDD practices.',
        'Enhanced search capabilities using AWS Elasticsearch, improving content discovery and performance.',
        'Developed a machine learning-based food recommendation system for the MSG venue app using Python, turicreate, and AWS Jupyter Notebooks.',
        'Built frontend features using React, Redux, and JavaScript ES6, supported by Jest unit testing.',
        'Worked across the full application stack, including WordPress, PHP 7, MySQL, AWS, React, Redux, Elasticsearch, Docker, and PHPUnit.',
      ],
    },
  ],
  earlierExperience: [
    {
      company: 'West Elm',
      location: 'Brooklyn, NY',
      title: 'Senior Software Engineer',
      website: 'www.westelm.com',
      dates: 'Jun 2018 – Mar 2019',
      bullets: [
        'Contributed to large-scale ecommerce platform development across mobile and desktop, modernizing frontend architecture.',
        'Improved core shopping experiences and implemented multi-buy bundle strategies.',
        'Built internal tools for product image optimization and merchandising workflows.',
        'Enhanced store locator functionality and implemented SEO improvements across Williams-Sonoma brands.',
        'Refactored legacy DOJO codebases to modern JavaScript ES6.',
        'Extended Adobe Experience Manager (AEM) backend functionality using Java 8 and JUnit.',
      ],
    },
    {
      company: 'DDB Health',
      location: 'New York, NY',
      title: 'Front-End Developer',
      website: 'www.ddbhealth.com',
      dates: 'Sep 2017 – Mar 2018',
      bullets: [
        'Developed interactive healthcare applications using Angular, TypeScript, Electron, and Node.js.',
        'Developed and maintained WordPress-based websites and digital platforms for enterprise healthcare clients, integrating custom frontend functionality with CMS-managed content.',
        'Delivered Veeva presentation systems and other interactive digital experiences for pharmaceutical and healthcare clients.',
      ],
    },
    {
      company: 'High 5 Games',
      location: 'New York, NY',
      title: 'Senior PHP Developer (Full Stack)',
      website: 'www.high5games.com',
      dates: 'Aug 2016 – Feb 2017',
      bullets: [
        'Refactored legacy PHP5 systems to PHP7 and Laravel, creating reusable frameworks for future development.',
        'Decoupled frontend and backend logic, improving scalability and maintainability.',
        'Migrated MySQL queries to Laravel Eloquent ORM with seeds and migrations.',
        'Developed Facebook app integrations and modernized JavaScript codebases using ES6 and Gulp.',
      ],
    },
  ],
  additionalRoles: [
    {
      title: 'Gucci – Senior Developer (2011–2014)',
      bullets: ['Built and maintained Gucci.com, mobile platforms, ecommerce experiences, and a custom CMS using Ruby on Rails.'],
    },
    {
      title: 'Nickelodeon / Nick Jr. / Noggin – Senior Developer (2007)',
      bullets: ['Developed search platforms using Google Search Appliance for high-traffic media properties.'],
    },
    {
      title: 'Condé Nast / CondeNet – Front-End Developer (2007–2008)',
      bullets: ['Built interactive media experiences and authored technical specifications for large-scale editorial and content-driven platforms.'],
    },
    {
      text: 'Earlier consulting and contract roles include Sundance Channel, CDM Group, DraftFCB, Arc90, Trimerous LLC, and multiple digital agencies, delivering WordPress and custom CMS solutions, large-scale web applications, ecommerce platforms, and interactive media experiences.',
    },
  ],
  education: [
    {
      institution: 'General Assembly (NYC)',
      program: 'Data Science / Machine Learning',
      dates: 'Dec 2019 – Mar 2020',
      detail: 'Python, K-means, Regression Models, Decision Trees, Random Forests, Neural Networks',
    },
    {
      institution: 'Central Connecticut State University',
      program: 'Computer Science Major, Math Minor',
      dates: '2000–2005',
    },
  ],
  selectedAchievements: [
    'Led architecture of AI-enabled systems integrating OpenAI services and MCP protocols in enterprise environments.',
    'Delivered scalable cloud solutions across AWS and Azure for mission-critical applications.',
    'Reduced manual workflows and improved engineering efficiency through automation and system design improvements.',
    'Consistently owned and delivered end-to-end systems across enterprise consulting, media, and ecommerce.',
    'Architected and launched Music Battle X (MBX), a full-stack web and mobile music competition platform integrating React, Laravel, Capacitor, cloud infrastructure, multimedia workflows, and modern DevOps practices.',
  ],
  references: 'References available upon request',
};
