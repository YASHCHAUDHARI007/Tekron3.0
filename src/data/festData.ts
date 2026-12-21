// Mirrored placeholder data based on Tekron 2.0 (tekronfest.com) — update with finalized Tekron 3.0 details
// Dates not yet announced read TBD. Prize pools, fees, people and contacts are last edition's until replaced.

export type CompetitionCategory = 'Coding' | 'Robotics' | 'Gaming' | 'Music'
export interface Competition {
  id: string; title: string; category: CompetitionCategory; summary: string; teamSize: string; prizePool: string; date: string; mode: string
  sections: { title: string; items: string[] }[]
  contacts: { name: string; phone: string }[]
}
export interface Person { name: string; role: string; image: string; kind: 'tech-panel' | 'artist' | 'influencer'; bio?: string; link?: string; note?: string }
export interface Partner { name: string; logo: string; tier: 'Partner' | 'Associate partner' | 'Collaborator' }
export interface Contact { department: string; name: string; phone: string; email: string }

export const FEST = {
  name: 'Tekron 3.0',
  edition: '3.0',
  year: '2027',
  dates: 'TBD',
  tagline: 'A journey through time',
  hosts: 'Newton School of Technology × Ajeenkya DY Patil University',
  intro: "Tekron is a premier tech fest that celebrates innovation, creativity, and problem-solving. It brings together tech enthusiasts, developers, designers, and innovators to compete, collaborate, and explore cutting-edge technologies. Through exciting events, workshops, and challenges, Tekron aims to ignite curiosity, encourage learning, and inspire the next generation of technologists.",
  vision: 'To create a future where technology is not just learned, but experienced. Tekron envisions a playground of innovation where curiosity fuels creation, students experiment fearlessly, and ideas evolve into real-world solutions that shape tomorrow.',
  mission: 'To empower the next generation of innovators by providing the skills, network, and opportunities needed to thrive in a tech-driven world. Through competitions, workshops, and collaborative challenges, Tekron aims to build a community that codes boldly, thinks critically, and debugs the problems of the future, together.',
  // Last edition's totals, shown as such
  stats: [
    { label: 'Participants', value: '2,583+' },
    { label: 'Competitions', value: '8' },
    { label: 'Events', value: '12+' },
    { label: 'Prize pool', value: '₹4L+' },
    { label: 'Edition', value: '3.0' },
  ],
  venue: {
    name: 'Ajeenkya DY Patil University',
    campus: 'Newton School of Technology, ADYPU campus',
    address: 'Charholi Budruk, via Lohegaon, Pune 412105',
    mapEmbed: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3854.7980601043187!2d73.90934667520087!3d18.621257666090994!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3bc2c71e08905091%3A0x51ca0d931361c1bc!2sAjeenkya%20DY%20Patil%20University!5e1!3m2!1sen!2sin!4v1768762920677!5m2!1sen!2sin',
    mapLink: 'https://maps.google.com/?q=Ajeenkya+DY+Patil+University+Pune',
  },
  email: 'tekronfest@newtonschool.co',
  socials: [
    { label: 'Instagram', href: 'https://www.instagram.com/tekronfest/' },
    { label: 'YouTube', href: 'https://www.youtube.com/@NewtonSchoolOfTechnology-ADYPU' },
  ],
} as const

export const COMPETITIONS: Competition[] = [
  {
    id: "hackron",
    title: "Hackron",
    category: "Coding",
    summary: "Agentic AI Hackathon 2.0 is a 24-hour offline hackathon where students build real AI agents capable of thinking, planning, using tools, and completing tasks autonomously. Join the future of AI — Agentic Systems — through hands-on learning and competitive building.",
    teamSize: "3-5 Members",
    prizePool: "₹75,000",
    date: "TBD",
    mode: "Offline",
    sections: [
      {
        title: "Event Details",
        items: [
          "Theme: Agentic AI (Thinking, Planning, Tool Use)",
          "Mode: Offline (24-Hour Overnight)",
          "Venue: ADYPU, School of Management, Pune",
          "Eligibility: All Indian UG students (Any branch/year)",
          "Registration Fee: ₹699 per team"
        ]
      },
      {
        title: "What to Expect",
        items: [
          "2-hour pre-hackathon Agentic AI Workshop",
          "Build AI agents that use APIs & tools",
          "Agent League: India's first live AI-vs-AI arena",
          "Exclusive builder badges & Agent Passport",
          "Top agents showcased on AgentIndia.dev"
        ]
      },
      {
        title: "Submission Requirements",
        items: [
          "GitHub Repository (code + tool integrations)",
          "README with setup instructions",
          "Architecture Diagram",
          "Demo Video (2–3 mins)",
          "Write-Up: Problem, Approach, Working"
        ]
      },
      {
        title: "Judging Criteria",
        items: [
          "Planning & Reasoning",
          "Tool Use / API Integration",
          "Execution & Reliability",
          "Impact & Usefulness",
          "Demo Quality"
        ]
      }
    ],
    contacts: [
      {
        name: "Premansh Behl",
        phone: "+91 93102 83372"
      }
    ]
  },
  {
    id: "codewars",
    title: "CodeWars",
    category: "Coding",
    summary: "CodeWars is a flagship competitive programming contest designed to challenge students’ problem-solving skills, algorithmic thinking, and coding efficiency in a high-pressure environment. The contest follows an ICPC-style individual format.",
    teamSize: "Individual",
    prizePool: "₹50,000",
    date: "TBD",
    mode: "Online + offline",
    sections: [
      {
        title: "Round 1: Online Qualification",
        items: [
          "Date: TBD",
          "Mode: Online (Platform on Community)",
          "Prize Pool: ₹10,000 (1st: ₹5k, 2nd: ₹3k, 3rd: ₹2k)",
          "Selection: Top performers qualify for Offline Finals"
        ]
      },
      {
        title: "Round 2: Offline Final",
        items: [
          "Date: TBD",
          "Venue: Newton School of Technology - ADYPU",
          "Duration: 3 Hours (Fully proctored)",
          "Prize Pool: ₹40,000 (1st: ₹18k, 2nd: ₹13k, 3rd: ₹9k)",
          "Goodies for Ranks 4th–10th"
        ]
      },
      {
        title: "Format & Eligibility",
        items: [
          "ICPC-style scoring (Problems solved + Penalty)",
          "Strict anti-plagiarism and fair-play policies",
          "Individual participation only (No teams)",
          "Open exclusively to students; Free registration"
        ]
      }
    ],
    contacts: [
      {
        name: "Harshit Jain",
        phone: "+91 74278 87050"
      }
    ]
  },
  {
    id: "drone-havoc",
    title: "Drone Havoc",
    category: "Robotics",
    summary: "Drone Havoc is an adrenaline-filled drone racing and obstacle navigation competition featuring timed trials, knockout rounds, and finals in a specially designed arena with aerial obstacles and checkpoints.",
    teamSize: "Max 4 Members",
    prizePool: "₹75,000",
    date: "TBD",
    mode: "Offline",
    sections: [
      {
        title: "Drone Specifications",
        items: [
          "Custom-built drones ONLY; No commercial/DJI drones",
          "Max Weight: 2.5 kg (including battery)",
          "Connectivity: Wireless only; FPV goggles NOT allowed",
          "Fail-safe system verification mandatory"
        ]
      },
      {
        title: "Event Format",
        items: [
          "Qualifiers: Time-based trial runs",
          "Knockouts: Best-time elimination",
          "Semifinals: Extended obstacle navigation",
          "Finals: Combined speed and precision challenge"
        ]
      },
      {
        title: "Gameplay & Rules",
        items: [
          "Max 2 members in arena (1 Pilot, 1 Co-pilot)",
          "Checkpoints act as relaunch points if crash occurs",
          "Inactivity Rule: 30 seconds termination",
          "Early take-off results in time penalty"
        ]
      },
      {
        title: "Scoring & Penalties",
        items: [
          "Criteria: Fastest completion, successful clearance, accuracy",
          "Missing/Skipping obstacle: +2 seconds",
          "Intentional contact or unsafe flying: Disqualification"
        ]
      },
      {
        title: "Prize Pool",
        items: [
          "1st Prize: ₹45,000",
          "2nd Prize: ₹30,000"
        ]
      }
    ],
    contacts: [
      {
        name: "Gopi Raman Thakur",
        phone: "+91 90048 52241"
      }
    ]
  },
  {
    id: "robo-kick",
    title: "Robo Kick",
    category: "Robotics",
    summary: "Design and control robots to play soccer. Strategy and engineering come together in this robotic sports showdown where teams compete to score goals in an arena.",
    teamSize: "Up to 5 Members",
    prizePool: "₹75,000",
    date: "TBD",
    mode: "Offline",
    sections: [
      {
        title: "Robot Specifications",
        items: [
          "Max Weight: 5 kg (5% tolerance)",
          "Max Dimensions: 30x30x30 cm",
          "Power: Max 24V DC",
          "Connectivity: Wired/Wireless (Wire max 1.3x diagonal)"
        ]
      },
      {
        title: "Event Format",
        items: [
          "Knockouts: 1-minute halves",
          "Quarters/Semis: 1.5-minute halves",
          "Finals: 2.5-minute halves",
          "Game Start: Ball at center, robots at goalposts"
        ]
      },
      {
        title: "Gameplay & Scoring",
        items: [
          "3 points per goal; winner by total points",
          "1st foul excused, subsequent: -1 point",
          "Inactive bot for 45s = Win to opponent",
          "Repair: 1 min free, +1 min with -1 point",
          "Pneumatics allowed (Non-flammable, max 6 bar)"
        ]
      },
      {
        title: "Arena Specifications",
        items: [
          "Dimensions: 243.84 cm × 121.92 cm",
          "Goal Post: 30 cm × 20 cm",
          "Surface: Plywood with green carpet",
          "Ball: Lightweight tennis ball"
        ]
      },
      {
        title: "Important Dates",
        items: [
          "Registration & Video: TBD",
          "Event Day: TBD (9:30 AM IST)"
        ]
      },
      {
        title: "Prize Pool",
        items: [
          "1st Prize: ₹40,000",
          "2nd Prize: ₹25,000",
          "3rd Prize: ₹10,000"
        ]
      }
    ],
    contacts: [
      {
        name: "Vansh Agarwal",
        phone: "+91 70375 99455"
      }
    ]
  },
  {
    id: "throttle-x",
    title: "Throttle X",
    category: "Robotics",
    summary: "Welcome to RC Car Race (electric only), a thrilling enthusiast competition to check the control of players on their joysticks.\n\nTime: 4–7 hours\nVenue: Oval Ground\nEach team will get to show their full potential in the arena while competing with other competitors.",
    teamSize: "Teams",
    prizePool: "₹60,000",
    date: "TBD",
    mode: "Offline",
    sections: [
      {
        title: "Event Flow (Tentative)",
        items: [
          "10:00 AM: Registration verification at NST × ADYPU",
          "11:00 AM – 3:00 PM: Rounds",
          "3:00 PM – 4:00 PM: Finals",
          "4:30 PM: Winners announced"
        ]
      },
      {
        title: "Race Format",
        items: [
          "RC cars will compete against each other in designated race rounds.",
          "The competition format and round details will be communicated to teams one day before the event."
        ]
      },
      {
        title: "Technical Specifications",
        items: [
          "Dimensions: Max 50cm(L) x 30cm(W) x 30cm(H)",
          "Motors: Electric (Brushless/Brushed) only, No fuel/combustion",
          "Battery: Max 24V (LiPo, Li-ion, NiMH), safely enclosed",
          "Transmission: Single-speed only, 2WD or 4WD"
        ]
      },
      {
        title: "Radio Equipment & Restrictions",
        items: [
          "Channels: Only 2 channels (Steering + Throttle)",
          "Frequency: 2.4 GHz DSM/DSS (Notify transmission details)",
          "No advanced radio features, frequency swapping, or electronic stabilizers/gyros"
        ]
      },
      {
        title: "Arena & Rules",
        items: [
          "Track: 30-35m length, 2-4m width",
          "Surfaces: Dirt, Asphalt, Mixed (Mud, Gravel, Sand, Grease)",
          "Features: Sharp turns, Ramps, Slalom, Banked turns, Dual vertical loops",
          "Sequential validation of obstacles is mandatory",
          "Timer does not stop during crashes or resets"
        ]
      },
      {
        title: "Penalties",
        items: [
          "Hitting an obstacle: +2 seconds",
          "Skipping one obstacle (once): +5 seconds",
          "Skipping multiple: +5s each / Disqualification",
          "Cutting corners intentionally: Disqualification",
          "Touching car during race: +10 seconds",
          "Damaging another team’s car: +15 seconds",
          "Unsportsmanlike behavior: Judge’s discretion"
        ]
      },
      {
        title: "Additional Guidelines",
        items: [
          "Marshaling: Assisted flipped cars reset to last obstacle",
          "Spectators: Must stay in designated areas, no track entry",
          "Disputes: Race Director has final authority",
          "Weather: Postponement possible if needed"
        ]
      },
      {
        title: "Prize Pool Breakdown",
        items: [
          "Total Pool: ₹60,000",
          "1st Prize: ₹30,000",
          "2nd Prize: ₹20,000",
          "3rd Prize: ₹10,000"
        ]
      }
    ],
    contacts: [
      {
        name: "Vansh Agarwal",
        phone: "+91 70375 99455"
      }
    ]
  },
  {
    id: "sargam",
    title: "Sargam (Battle of Bands)",
    category: "Music",
    summary: "A high-energy live music competition designed to showcase the best emerging college bands. Emphasizing originality, musicianship, synchronization, and stage presence.",
    teamSize: "3-7 Members",
    prizePool: "₹30,000",
    date: "TBD",
    mode: "Offline",
    sections: [
      {
        title: "Round 1: Online Qualifiers",
        items: [
          "Date: TBD",
          "Submission: 3-5 mins live performance video",
          "Unedited audio/video; all members visible",
          "Selection: 16 Shortlisted bands qualify for Finals"
        ]
      },
      {
        title: "Round 2: Live Stage Finals",
        items: [
          "Date: TBD",
          "Time: Max 15 mins (including setup & soundcheck)",
          "Live performing members must match the video submission",
          "No auto-tune, backing tracks, or pre-recorded audio allowed"
        ]
      },
      {
        title: "Eligibility & Rules",
        items: [
          "Open to college/university bands ONLY",
          "Team Size: 3-7 members; one band per participant",
          "Bands must bring instruments (Drum kit provided)",
          "Valid College ID required"
        ]
      },
      {
        title: "Prize Pool",
        items: [
          "Winner: ₹20,000 + Trophy",
          "First Runner-up: ₹10,000",
          "Certificates for all participating bands"
        ]
      }
    ],
    contacts: [
      {
        name: "Yashpreet Gupta",
        phone: "+91 96312 85203"
      },
      {
        name: "Sarthak Ghoderao",
        phone: "+91 82375 56659"
      }
    ]
  },
  {
    id: "bgmi",
    title: "BGMI",
    category: "Gaming",
    summary: "The BGMI Tournament at TEKRON 3.0 is a high-stakes competitive esports event featuring a structured qualification pathway from Online Qualifiers to the Grand Finals.",
    teamSize: "4 Members",
    prizePool: "₹30,000",
    date: "TBD",
    mode: "Online",
    sections: [
      {
        title: "Tournament Structure",
        items: [
          "Stage 1: Online Qualifiers (TBD)",
          "Stage 2: Semifinals (24 Teams, 3 Groups of 8)",
          "Stage 3: Qualification for Finals (Top 16 cumulative)",
          "Stage 4: Grand Finals (TBD, 10 AM - 6 PM)"
        ]
      },
      {
        title: "Match Format",
        items: [
          "Maps: Erangel, Miramar, Rondo",
          "Semifinals: 6 inter-group matches per team",
          "Strict anti-cheat and mobile-only (no emulators)"
        ]
      },
      {
        title: "Prize Pool",
        items: [
          "1st Place: ₹15,000",
          "2nd Place: ₹10,000",
          "3rd Place: ₹5,000"
        ]
      }
    ],
    contacts: [
      {
        name: "Harshit Jain",
        phone: "+91 74278 87050"
      },
      {
        name: "Mohammad Mustafa",
        phone: "+91 96966 23132"
      }
    ]
  },
  {
    id: "last-goal-standing",
    title: "Last Goal Standing (FC24)",
    category: "Gaming",
    summary: "Last Goal Standing is a competitive FIFA 1v1 college tournament designed to test individual skill, quick decision-making, and fair play. The event follows a simple single knock-out format.",
    teamSize: "1 Player",
    prizePool: "₹4,000",
    date: "TBD",
    mode: "Offline",
    sections: [
      {
        title: "Tournament Format",
        items: [
          "Single knock-out 1v1 tournament",
          "Each team consists of one (1) player",
          "Each match consists of one FIFA game",
          "Winner advances to the next round"
        ]
      },
      {
        title: "Game Settings",
        items: [
          "Game: EA Sports FIFA",
          "Match Duration: 12 minutes (6-minute halves)",
          "Game Speed: Normal",
          "Difficulty Level: Legendary",
          "Teams: All teams available in the original game are allowed"
        ]
      },
      {
        title: "Rules & Code of Conduct",
        items: [
          "No coaching or external assistance is allowed during matches",
          "Controllers will be provided; players may use their own controllers if preferred",
          "Players must be familiar with controller settings before the match begins",
          "If a match ends in a draw, the winner will be decided by a penalty shootout"
        ]
      },
      {
        title: "Prize Pool",
        items: [
          "Total Prize Pool: ₹4,000",
          "Prize distribution will be announced by the organizers"
        ]
      },
      {
        title: "Administration",
        items: [
          "Participation in this tournament implies full acceptance of all rules stated above. All decisions made by the Game Administrators are final and binding.",
          "Stay calm. Play smart. Score the last goal."
        ]
      }
    ],
    contacts: []
  }
]

export const PEOPLE: Person[] = [
  {
    name: "Dharmik Bapodara",
    role: "Co-Founder – Youth Energy",
    image: "/images/mirrored/people/dharmik_bapodara.webp",
    kind: "tech-panel",
    bio: "Ex-Team Captain – AXLR8R Formula Racing. Leader in youth-driven communities and high-performance engineering teams.",
    link: "https://www.linkedin.com/in/dharmikbapodara/"
  },
  {
    name: "Samyak Jain",
    role: "Co-Founder – ZEKO AI | CEO – MyWays.ai",
    image: "/images/mirrored/people/samyak_jain.webp",
    kind: "tech-panel",
    bio: "AI entrepreneur driving innovation at the intersection of technology and real-world problem solving.",
    link: "https://www.linkedin.com/in/jain-samyak/"
  },
  {
    name: "Anuj Rehan",
    role: "Singer",
    image: "/images/mirrored/people/anuj_rehan.webp",
    kind: "artist"
  },
  {
    name: "Shreya Baruah",
    role: "Singer",
    image: "/images/mirrored/people/shreya_baruah.webp",
    kind: "artist"
  },
  {
    name: "Dj Vishvek",
    role: "DJ",
    image: "/images/mirrored/people/dj_vishvek.webp",
    kind: "artist"
  },
  {
    name: "Shreya Jain",
    role: "Singer / Performer",
    image: "/images/mirrored/people/shreya_jain.webp",
    kind: "artist"
  },
  {
    name: "Dj Suitup",
    role: "DJ",
    image: "/images/mirrored/people/dj_suitup.webp",
    kind: "artist"
  },
  {
    name: "Kullu Baazi",
    role: "Standup Comedy",
    image: "/images/mirrored/people/kullu_baazi.webp",
    kind: "artist"
  },
  {
    name: "Dj Naairo",
    role: "DJ",
    image: "/images/mirrored/people/dj_naairo.webp",
    kind: "artist"
  },
  {
    name: "Rohit Nagar",
    role: "Content Creator",
    image: "/images/mirrored/people/rohit_nagar.webp",
    kind: "influencer"
  },
  {
    name: "Iqlipse Nova",
    role: "Singer / Content Creator",
    image: "/images/mirrored/people/iqlipse_nova.webp",
    kind: "influencer"
  },
  {
    name: "Eknoor Singh",
    role: "Content Creator",
    image: "/images/mirrored/people/eknoor_singh.webp",
    kind: "influencer"
  },
  {
    name: "Bhagyashree Limaye",
    role: "Content Creator/Actor",
    image: "/images/mirrored/people/bhagyashree_limaye.webp",
    kind: "influencer",
    note: "with Under25"
  },
  {
    name: "Arjun Pandey",
    role: "Content Creator",
    image: "/images/mirrored/people/arjun_pandey.webp",
    kind: "influencer",
    note: "with Under25"
  },
  {
    name: "Drishti Sharma",
    role: "Content Creator",
    image: "/images/mirrored/people/drishti_sharma.webp",
    kind: "influencer"
  },
  {
    name: "Yash Garg",
    role: "Tech Influencer",
    image: "/images/mirrored/people/yash_garg.webp",
    kind: "influencer"
  },
  {
    name: "Arsh Goyal",
    role: "Career Mentor",
    image: "/images/mirrored/people/arsh_goyal.webp",
    kind: "influencer"
  },
  {
    name: "Bharat Chandak",
    role: "Keynote Speaker",
    image: "/images/mirrored/people/bharat_chandak.webp",
    kind: "influencer"
  },
  {
    name: "Akash Majumder",
    role: "Finance Catalyst",
    image: "/images/mirrored/people/akash_majumder.webp",
    kind: "influencer"
  }
]

export const PARTNERS: Partner[] = [
  {
    name: "Pizza Hut",
    logo: "/images/mirrored/sponsors/pizza_hut.webp",
    tier: "Partner"
  },
  {
    name: "Monster Energy",
    logo: "/images/mirrored/sponsors/monster_energy.webp",
    tier: "Partner"
  },
  {
    name: "Interview Buddy",
    logo: "/images/mirrored/sponsors/interview_buddy.webp",
    tier: "Partner"
  },
  {
    name: "Wet n Joy",
    logo: "/images/mirrored/sponsors/wet_n_joy.webp",
    tier: "Partner"
  },
  {
    name: "Ajex eSports",
    logo: "/images/mirrored/sponsors/ajex_esports.webp",
    tier: "Partner"
  },
  {
    name: "AFDC",
    logo: "/images/mirrored/sponsors/afdc.webp",
    tier: "Partner"
  },
  {
    name: "Jiny Entertainments",
    logo: "/images/mirrored/sponsors/jiny_entertainments_v2.webp",
    tier: "Partner"
  },
  {
    name: "The Paradise India",
    logo: "/images/mirrored/sponsors/the_paradise_india.webp",
    tier: "Partner"
  },
  {
    name: "Prera",
    logo: "/images/mirrored/sponsors/prera.webp",
    tier: "Associate partner"
  },
  {
    name: "GeeksforGeeks",
    logo: "/images/mirrored/sponsors/gfg.webp",
    tier: "Partner"
  },
  {
    name: "Under25",
    logo: "/images/mirrored/sponsors/under25.webp",
    tier: "Collaborator"
  }
]

export const SPONSOR_TIERS: { name: string; price: string; perks: string[] }[] = [
  {
    name: "Title Sponsor",
    price: "₹5,00,000",
    perks: [
      "Naming rights as \"TEKRON 3.0 - Powered by [Title Sponsor]\".",
      "Top logo placement in the official brochure shared across 250+ colleges and 15,000+ participants, with a clickable hyperlink redirecting to your website.",
      "Brand presence across the official TEKRON 3.0 website (homepage + sponsor section), and visibility on all TEKRON 3.0 creatives, posts, and announcements, with stage acknowledgment during inauguration and closing ceremonies.",
      "Three Instagram feed posts, daily story mentions throughout the festival, and one exclusive promotional reel from the official TEKRON page featuring your brand/product (if provided).",
      "Logo featured across all TEKRON 3.0 social media posts, official theme video, aftermovie, and certificates.",
      "YouTube brand feature on the Newton School of Technology – ADYPU official channel (11K+ subscribers).",
      "Logo exposure on the main stage backdrop, 5-8 high-visibility standees, venue banners, and official TEKRON merchandise worn by Core Committee (CC) and Organising Committee (OC) members.",
      "Prime stall space at the event venue for direct brand engagement.",
      "Dedicated PR activity and brand endorsement reel during the event.",
      "25 complimentary all-access passes with priority access to the Inauguration and Closing Ceremonies, including an opportunity for a brief on-stage brand interaction."
    ]
  },
  {
    name: "Co-powered By Sponsor",
    price: "₹1,00,000",
    perks: [
      "Naming rights as \"Co-Powered By\" for TEKRON 3.0.",
      "Logo mention in the official brochure shared across 250+ colleges and 15,000+ participants, with a clickable hyperlink redirecting to your website.",
      "Brand presence across official TEKRON 3.0 website (sponsor section) with redirect link, and acknowledgment before and after major events.",
      "Two Instagram feed posts, daily story mentions during the festival days, and one promotional reel from the official TEKRON page featuring your brand/product (if provided).",
      "Logo appearance across select TEKRON 3.0 social media posts, official theme video, and aftermovie.",
      "YouTube brand feature on the Newton School of Technology – ADYPU official channel (11K+ subscribers).",
      "Logo exposure on main banner standees (3-5), banners across multiple event venues, and official TEKRON merchandise worn by Core Committee (CC) and Organising Committee (OC) members.",
      "15 complimentary passes with invitation to the Inauguration and Closing Ceremonies, including an opportunity for a brief brand interaction."
    ]
  },
  {
    name: "Associate Partner",
    price: "₹50,000",
    perks: [
      "Naming rights as \"Associate Partner\" for TEKRON 3.0.",
      "Logo mention in the official brochure, shared across 250+ colleges and 15,000+ participants.",
      "Logo appearance on the official TEKRON 3.0 website sponsor section with redirect link.",
      "One Instagram post on the official festival page featuring your logo and product/service images (if provided).",
      "Story mentions from the official festival page during the festival days.",
      "Logo featured in the official aftermovie of TEKRON 3.0.",
      "YouTube brand mention on the Newton School of Technology – ADYPU official channel.",
      "Logo exposure on the main banner standees placed across event venues (2-3).",
      "10 complimentary passes for our event."
    ]
  },
  {
    name: "Concert Sponsor",
    price: "Custom Package",
    perks: [
      "Recognition as \"Live Experience Partner\" for TEKRON 3.0.",
      "Logo mention in the official brochure shared across 250+ colleges and 15,000+ participants, and logo appearance on the official TEKRON 3.0 website (sponsor section) with redirect link.",
      "Brand visibility across concert-specific creatives, promotions, and announcements, including two Instagram feed posts, concert-day story mentions, and one promotional reel from the official TEKRON page.",
      "Logo featured on the concert stage backdrop, LED screens (if applicable), and venue banners, with stage acknowledgment and brand mention by the host/anchor during the concert.",
      "Logo inclusion in the official concert aftermovie / TEKRON aftermovie, along with a YouTube brand mention in the concert recap or highlight video on the Newton School of Technology – ADYPU official channel.",
      "20 complimentary passes including VIP / front-zone access (as applicable), with invitation to the event."
    ]
  },
  {
    name: "Barter / in-kind Partner",
    price: "In kind",
    perks: [
      "Recognition as \"Barter / In-Kind Partner\" for TEKRON 3.0.",
      "Logo mention in the official brochure shared across 250+ colleges and 15,000+ participants.",
      "Logo appearance on the official TEKRON 3.0 website (sponsor section) with redirect link.",
      "One Instagram feed post on the official festival page featuring your brand/logo.",
      "Logo appearance on select TEKRON 3.0 social media posts and inclusion in the official aftermovie.",
      "Logo exposure on shared banner standees or designated partner branding areas at the venue (as applicable).",
      "Acknowledgment during relevant event sessions or announcements.",
      "Limited complimentary passes for the event (quantity as mutually agreed)."
    ]
  }
]

export const FOOD_STALLS = [
  {
    name: "BOM Cafe",
    logo: "/images/mirrored/food/bom_cafe.webp"
  },
  {
    name: "Taco Bell",
    logo: "/images/mirrored/food/taco_bell.webp"
  },
  {
    name: "House of Ice Cream",
    logo: "/images/mirrored/food/house_of_icecream.webp"
  },
  {
    name: "Maanshh Chowrangi",
    logo: "/images/mirrored/food/maanshh_chowrangi.webp"
  },
  {
    name: "AaniyouU",
    logo: "/images/mirrored/food/aaniyou_u.webp"
  }
]

export const HOSPITALITY = {
  stays: [
  {
    name: "Aditya Rooms and PGs",
    address: "Near Porwal Road, Lohegaon, D Y Patil University, Pune, Maharashtra 411047.",
    distance: "800m from ADYPU"
  },
  {
    name: "Happy Palace Hotels",
    address: "Lane No. 3, Nimbalkar Nagar, DY Patil Road, Pune, Maharashtra 411047.",
    distance: "1000m from ADYPU"
  },
  {
    name: "Master HomeStay",
    address: "Lane No. 9, Nimbalkar Nagar, DY Patil Road, Pune, Maharashtra 411047.",
    distance: "1200m from ADYPU"
  }
],
  travel: [
  {
    from: "Pune Junction (PUNE)",
    distance: "~13km",
    time: "~1 hour",
    by: "Uber, Ola, Rapido"
  },
  {
    from: "Pune Airport (PNQ)",
    distance: "~6km",
    time: "~30 mins",
    by: "Uber, Ola, Auto, Rapido"
  },
  {
    from: "Sangamwadi Bus Station",
    distance: "~6km",
    time: "~30 mins",
    by: "Uber, Ola, Auto, Rapido"
  },
  {
    from: "Swargate Bus Station",
    distance: "~20km",
    time: "~1.5 hours",
    by: "Uber, Ola, Auto, Rapido"
  }
],
  food: [
  {
    name: "Main Cafeteria",
    detail: "ADYPU Campus Cafeteria - Meals served 8:00 AM - 9:00 PM."
  },
  {
    name: "TEKRON Food Court",
    detail: "Exclusive event food stalls with diverse cuisines."
  }
],
  // Arrival protocol, from last edition's campus guidelines
  protocol: [
    'Carry your Tekron digital pass and college ID at all times.',
    'Follow university safety rules and keep to campus decorum.',
    'Meals: the ADYPU cafeteria serves 8:00 AM to 9:00 PM; the Tekron food court runs during the fest.',
  ],
  head: { name: 'Ayush Shukla', role: 'Hospitality head (Tekron 2.0)', phone: '+91 78753 93239', email: 'ayush.shukla@adypu.edu.in', brief: 'On-campus logistics, accommodation requests and transport support.' },
}

export const CONTACTS: Contact[] = [
  {
    department: "Tech",
    name: "Ved Bhadani",
    phone: "+91 95467 85861",
    email: "ved.bhadani@adypu.edu.in"
  },
  {
    department: "Registrations & competitions",
    name: "Vansh Agarwal",
    phone: "+91 70375 99455",
    email: "vansh.agarwal@adypu.edu.in"
  },
  {
    department: "Sponsorship",
    name: "Harshit Jain",
    phone: "+91 74278 87050",
    email: "harshit.jain@adypu.edu.in"
  },
  {
    department: "Marketing & PR",
    name: "Vamshi Krishna Pendyala",
    phone: "+91 91215 07280",
    email: "vamshikrishna.pendyala@adypu.edu.in"
  },
  {
    department: "Hospitality",
    name: "Ayush Shukla",
    phone: "+91 78753 93239",
    email: "ayush.shukla@adypu.edu.in"
  }
]

export const GALLERY: { src: string; caption: string; category: 'Competitions' | 'Pro nights'; w: number; h: number }[] = [
  { src: '/images/mirrored/gallery/1.webp', caption: 'Drone Havoc: threading the hoops', category: 'Competitions', w: 1600, h: 900 },
  { src: '/images/mirrored/gallery/2.webp', caption: 'Robo Kick: a full crowd around the pitch', category: 'Competitions', w: 1600, h: 900 },
  { src: '/images/mirrored/gallery/3.webp', caption: 'Hackron: heads down at hour twenty', category: 'Competitions', w: 1280, h: 720 },
  { src: '/images/mirrored/gallery/4.webp', caption: 'Throttle X: the ramp run', category: 'Competitions', w: 1600, h: 900 },
  { src: '/images/mirrored/gallery/5.webp', caption: 'Hackron: building agents in teams', category: 'Competitions', w: 1280, h: 721 },
  { src: '/images/mirrored/gallery/6.webp', caption: 'Concert night on the main stage', category: 'Pro nights', w: 1600, h: 1200 },
]
