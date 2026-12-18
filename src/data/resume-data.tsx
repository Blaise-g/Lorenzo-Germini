import { GitHubIcon, LinkedInIcon, XIcon } from "@/components/icons";
import { CANONICAL_ORIGIN } from "@/lib/site-hosts";
import { ResumeData } from "./resume-data.types";

const SKILL_GROUPS: ResumeData["skillGroups"] = [
  {
    name: "Agentic engineering",
    skills: [
      "Production AI agents",
      "Harness & context engineering",
      "Evals & verification",
    ],
  },
  {
    name: "Product delivery",
    skills: [
      "0→1 product shipping",
      "Coding-agent workflows",
      "UI & design systems",
    ],
  },
];

export const RESUME_DATA: ResumeData = {
  name: "Lorenzo Germini",
  initials: "LG",
  location: "Cuneo, Italy, CET",
  roleLabel: "Product Builder & AI Engineer",
  newsletter: {
    name: "germinai",
    url: "https://lorenzogermini.substack.com",
  },
  about:
    "Product builder & AI engineer: owning products 0→1 across business, UX, and production AI agents, verified with evals",
  summary:
    "I'm a product builder and AI engineer, working end-to-end where business, UX, and AI engineering meet. I sit with stakeholders to define what to build, take products from zero to one across design, backend, frontend, and AI agents using coding-agent workflows, and verify that they hold up in production with evals.\n\nMost recently I built the agentic AI core of Complaion, a compliance platform for European SMEs getting and keeping ISO certifications: agents and automation workflows that combine business context with expert feedback, and the evaluations that show when they can be trusted with real compliance work and when they can't. Before that: AI for pharma manufacturing at GSK, biomedical-literature summarisation for a digital health product at Burgeon Labs, and a GenAI EdTech startup where I was the founding AI engineer and led MVP engineering. Technical depth only matters when it meets a real user problem.\n\nOutside work: sports, side projects, and rabbit holes on tech entrepreneurship and biohacking.",
  agentGuidance:
    "Looking for: fully remote full-time roles or freelance engagements (based in Italy, CET; open to EU, UK, and US/global remote teams via EoR, B2B contractor, or EU payroll — EU citizen, no EU sponsorship required) as a product builder, AI product engineer, applied AI engineer, forward deployed engineer, or founding generalist at an AI startup.\n\nGood fit for: sitting with business stakeholders to find where AI actually helps, prototyping from zero to one, and taking what works to production as the engineer who owns the backend, the interface, and the product calls in between; putting LLM agents into production where being wrong is expensive (regulated documentation, compliance, health, pharma manufacturing); building the eval and tracing harness for an AI system that already ships but nobody trusts yet.\n\nLess good fit for: research roles with no product surface, ML infrastructure work that ends at the model, or anything where shipping to real users is somebody else's problem.\n\nLanguages: Italian (native), English (fluent), French (working proficiency).",
  metaTitle: "Lorenzo Germini | Product Builder & AI Engineer",
  metaDescription:
    "Product builder & AI engineer: owning products 0→1 across business, UX, production AI agents & evals. Open to remote roles & freelance (CET).",
  writingPage: {
    standfirst:
      "Field notes, mostly from building with AI and the people building on it. No definitive guides. The advice changes every two days anyway. Published on germinai.",
    cadence: "new ones when there's something worth the send",
    leadCta: "Read the field note →",
    archiveLabel: "Read all posts on Substack →",
  },
  contactPage: {
    standfirst:
      "Roles, projects, or a reply to something I wrote. Email me directly or use the form; both land in the same inbox, and I answer from that address.",
    metaDescription:
      "Get in touch with Lorenzo Germini, product builder & AI engineer: email him directly or send a message through the form.",
    addressLabel: "Email",
    formHeading: "Or send a message",
    noScriptNotes: {
      sent: "Message sent. Thanks, it’s in my inbox, and I’ll reply to the address you gave.",
      invalid:
        "The message didn’t go through: a field was empty or too long. Fill it in and send again.",
    },
    labels: { name: "Name", email: "Email", message: "Message" },
    emailPlaceholder: "you@company.com",
    messageHint: "Plain text, up to 5,000 characters.",
    submit: "Send message",
    submitting: "Sending…",
    sent: {
      heading: "Message sent",
      body: "Thanks. It’s in my inbox, and I’ll reply to the address you gave.",
      again: "Write another message",
    },
    errors: {
      nameEmpty: "Enter your name.",
      nameTooLong: "Keep the name under 100 characters.",
      emailEmpty: "Enter an email address so I can reply.",
      emailInvalid: "That doesn’t look like an email address.",
      messageEmpty: "Write a message before sending.",
      messageTooLong: "Keep the message under 5,000 characters.",
    },
    failures: {
      unavailable: "The form isn’t connected right now. Write to",
      failed: "The message didn’t go through. Try again, or write to",
      rateLimited:
        "The form has taken too many messages for now. Try again later, or write to",
      invalid: "Some fields need another look. If it keeps failing, write to",
    },
  },
  homepage: {
    hero: {
      headline: {
        lead: "I turn business problems into AI products that ",
        emphasis: "work in production",
        trail: ".",
      },
      subhead:
        "Most recently, the AI engine behind Complaion, a compliance platform for ISO certifications: LLM agents doing real compliance work in the background, and the evals that show when they can't be trusted.",
      openTo:
        "Open to remote roles & freelance (CET): product builder, AI product engineer, or founding generalist at an AI startup.",
      cta: "Read the field notes ↓",
    },
    writing: {
      standingLine:
        "Field notes, mostly from building with AI, published on germinai. No definitive guides. Things I tried, what broke, and what earned its place.",
      featured: {
        title: "Drop the Bloat",
        excerpt:
          "Everything you hand a coding agent, it has to carry. Mine was hauling 35K tokens of instructions before I typed a word. A field note on cutting that to 13K, and on knowing when context stops earning its place.",
        /* Hand-pinned to the live post rather than derived from the feed: the
           homepage teaser is authored independently from the writing index. */
        href: "https://lorenzogermini.substack.com/p/drop-the-bloat",
        date: "2026-08-04T11:17:27.000Z",
        readingMinutes: 5,
      },
    },
    earlierRoles: [
      "A Stable Diffusion interior-design MVP, killed on the evidence",
      "Biomedical-literature summarisation at Burgeon Labs",
      "Fill-parameter ML at Roche, 20% faster than manual tuning",
      "EPFL MSc, Life Sciences Engineering",
    ],
    systems:
      "production AI agents · harness & eval verification · 0→1 shipping with coding agents",
  },
  /* Root-relative so `next/image` optimizes it: a studio portrait at 4:5, which
     is the aspect every frame that renders it uses. The JSON-LD absolutizes it
     against the canonical origin, the one consumer that needs a full URL. */
  avatarUrl: "/lorenzo-germini-portrait.jpg",
  personalWebsiteUrl: CANONICAL_ORIGIN,
  contact: {
    email: "hello@lorenzogermini.com",
    xHandle: "@_germinai",
    social: [
      {
        name: "GitHub",
        url: "https://github.com/Blaise-g",
        icon: GitHubIcon,
      },
      {
        name: "LinkedIn",
        url: "https://www.linkedin.com/in/lorenzogermini/",
        icon: LinkedInIcon,
      },
      {
        name: "X",
        url: "https://x.com/_germinai",
        icon: XIcon,
      },
    ],
  },
  education: [
    {
      school: "Swiss Federal Institute of Technology Lausanne (EPFL)",
      degree:
        "MSc in Life Sciences Engineering (Neuroscience & Neuroengineering; ML and deep learning coursework)",
      start: "2020",
      end: "2022",
    },
    {
      school: "Polytechnic of Turin",
      degree: "Bachelor's Degree in Electrical Engineering",
      start: "2017",
      end: "2020",
    },
  ],
  work: [
    {
      company: "Complaion",
      link: "https://www.complaion.com/",
      badges: ["Cuneo, Italy"],
      title: "AI Product Engineer",
      start: "May 2025",
      end: "Dec 2026",
      description: [
        "Complaion helps European SMEs implement, maintain, and get real value from ISO certifications.",
        "Shaped product decisions with business stakeholders and shipped AI features end-to-end, from problem definition to production, across AI, backend, and frontend.",
        "Built the agentic AI core of the product: agents and automation workflows that combine business context with expert feedback, backed by evaluations that track reliability in production.",
      ],
      homepageProof:
        "Shaped product decisions with business stakeholders and shipped AI features end-to-end, from problem definition to production, across AI, backend, and frontend. Built the agentic AI core of the product: agents and automation workflows that combine business context with expert feedback, backed by evaluations that track reliability in production.",
    },
    {
      company: "Stealth GenAI Startup",
      link: "",
      badges: ["Cuneo, Italy"],
      title: "Founding AI Engineer",
      start: "Nov 2024",
      end: "Apr 2025",
      description: [
        "Built the backend and GenAI API layer from zero on AWS (DynamoDB, Amplify, Lambda) for an EdTech product.",
        "Built a RAG stack on pgai with custom parsing pipelines for machine-readable and handwritten content, and used tracing and evaluation workflows to tune prompts and retrieval quality.",
        "Led MVP engineering, managing two other developers.",
      ],
      homepageProof:
        "Led MVP engineering with two other developers. Backend and GenAI API layer from zero on AWS, a RAG stack with custom parsing for handwritten input, plus the tracing and evals to tune retrieval.",
    },
    {
      company: "GSK",
      link: "https://www.gsk.com/en-gb/home/",
      badges: ["Saint-Amand-les-Eaux, France"],
      title: "AI Engineer",
      start: "Sep 2023",
      end: "Oct 2024",
      description: [
        "Found inefficiencies across pharmaceutical utilities with Python and multi-source sensor data, and designed water rejection strategies projected to save 10,000 m³ a year.",
        "Built anomaly detection and time-series forecasting for manufacturing operations, and semantic NLP for fault detection and maintenance decisions.",
        "Built natural-language interfaces and generative AI use cases that made plant data usable on the floor.",
      ],
      homepageProof:
        "Time-series forecasting and anomaly detection on plant sensor data, semantic NLP for fault detection, natural-language interfaces that made plant data usable on the floor, and a water-rejection strategy projected at 10,000 m³/year.",
    },
    {
      company: "Self Employed",
      link: "",
      badges: ["Cuneo, Italy"],
      title: "Teacher and Digital Freelancer",
      start: "Nov 2022",
      end: "Aug 2023",
      description: [
        "Taught math and physics at my old high school.",
        "Built an interior-design MVP with Stable Diffusion and Dreambooth fine-tuning on a hand-curated dataset of room designs I preprocessed myself. Killed it on the evidence after customer discovery.",
      ],
    },
    {
      company: "Burgeon Labs",
      link: "https://www.burgeonlabs.com/",
      badges: ["Geneva, Switzerland"],
      title: "Engineering Intern",
      start: "Feb 2022",
      end: "Oct 2022",
      description: [
        "Fine-tuned language models for abstractive summarization of biomedical literature, deployed as an end-to-end pipeline for the company's first digital health product.",
      ],
    },
    {
      company: "Roche",
      link: "https://www.roche.com/",
      badges: ["Basel, Switzerland"],
      title: "Summer Intern, Think Tank in Innovation & Sustainability",
      start: "Jul 2021",
      end: "Oct 2021",
      description: [
        "Took a personalized-medicine filling prototype through hardware-software integration testing, and built a gradient-boosted tree ML model that tunes fill parameters 20% faster than manual tuning.",
      ],
    },
  ],
  skills: SKILL_GROUPS.flatMap((group) => group.skills),
  skillGroups: SKILL_GROUPS,
  projects: [
    {
      title: "Quadrell",
      techStack: ["AI & Automations", "Websites", "SMBs"],
      description:
        "Websites, workflow automations, and AI workflows for small businesses and independent professionals — delivered end-to-end from brief to launch.",
      link: {
        label: "Quadrell",
        href: "https://quadrell.dev/",
      },
    },
    {
      title: "Biomedical Paper Summarizer",
      techStack: [
        "MSc Thesis Project",
        "Generative AI",
        "PyTorch",
        "Python",
        "Gradio",
      ],
      homepage: false,
      description:
        "MSc thesis work: an end-to-end pipeline that turns full-text biomedical papers into either a detailed analysis or a TL;DR, tuned on longevity and human-health literature.",
      link: {
        label: "Biomedical Paper Summarizer",
        href: "https://huggingface.co/spaces/Blaise-g/summarize-biomedical-papers-long-summary-or-tldr",
      },
    },
  ],
} as const;
