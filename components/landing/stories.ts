// Member stories shown on the public home page. Text and portraits come from https://jobhackers.global/success-stories/
// and are quoted as published there — edit the source page first, then mirror the change here. The stories are about the
// JobHackers Global programme, so the page labels them that way rather than as reviews of this app.

export type Story = {
  id: string;
  name: string;
  /** Country flag as published beside the name; absent for the confidential stories. */
  flag?: string;
  role?: string;
  /** Portrait in /public/testimonials. */
  img: string;
  /** The bold opening line of the story. */
  headline: string;
  body?: string;
  /** A short outcome for the hero ticker. Only stories with one appear there. */
  result?: string;
};

export const STORIES_URL = "https://jobhackers.global/success-stories/";

export const STORIES: Story[] = [
  {
    id: "geetha", name: "Geetha Ramachandrain", flag: "🇺🇸", role: "Finance Manager", img: "/testimonials/geetha-ramachandran.jpg",
    headline: "New Job in 60 days, in a very difficult Market.",
    body: "Outstanding experience, guidance & community: JHG had a significant, positive, and lasting impact in my life!",
    result: "New job in 60 days",
  },
  {
    id: "kate", name: "Kate Voltan", flag: "🇨🇦", role: "Digital Marketing", img: "/testimonials/kate-voltan.jpg",
    headline: "Three job offers in one week.",
    body: "Before JHG I had been applying for months with absolutely no success. No calls, no interviews. I started doubting my skills and wondering whether my 13 years of experience were only worth an entry-level job. I then discovered David Perry and his programme: I decided to go through every step thoroughly, even the parts that made me feel uncomfortable… My sense of purpose and my confidence grew with every step. Then it happened: 3 job offers in one week. I now have a Job I love, in my target organisation. Don't skip steps. Trust the process. The result is so worth it.",
    result: "3 job offers in one week",
  },
  {
    id: "alexandra", name: "Alexandra Morehouse", flag: "🇺🇸", role: "Chief Digital Officer", img: "/testimonials/alexandra-moorhouse.jpg",
    headline: "Two job offers within three weeks!",
    body: "JobHackers Global 100% surpasses the traditional outplacement paid by my former employer.",
    result: "2 job offers within 3 weeks",
  },
  {
    id: "barbara", name: "Barbara Hinnical", flag: "🇺🇸", role: "Spouse of a JobHacker", img: "/testimonials/barbara-hinnical.jpg",
    headline: "As the spouse of a JobHacker, I now believe…",
    body: "When my husband Clark told me he was joining a JobHackers.global bootcamp, I was skeptical: could this be a scam? There are plenty of people who prey on unemployed professionals. JHG was different: the daily assignments enabled him to know exactly what to do. The AI tools accelerated his work. The Accountability Buddy sessions helped Clark stay focused and work diligently every single day. So many of the Hacks were things we had never thought of: they made Clark stand out from other applicants. Yesterday he finally got a job. Therefore I highly recommend this programme.",
  },
  {
    id: "peter", name: "Peter O'Donnell", flag: "🇨🇦", role: "PMP", img: "/testimonials/peter-o-donnell.jpg",
    headline: "New Job in 22 days.",
    body: "I'm a career contractor: I parachute into corporate fires, fix the most pressing IT problems and move on. It's a great life, but re-entering into the job market feels harder after every contract. The JHG programme enabled me to land a new position in only 22 days. The curriculum is intense but well-structured: every step is designed to produce tangible assets that drive your progress. I've now used the JHG method twice, and I landed the new role I wanted both times. That is no accident: it’s a solid proof of Value.",
    result: "New job in 22 days",
  },
  {
    id: "bill", name: "Bill Gibbs", flag: "🇺🇸", role: "Sales Executive", img: "/testimonials/bill-gibbs.jpg",
    headline: "3 job offers in about 30 days… and a $60,000 raise!",
    body: "Hands down the decision I have made.",
    result: "3 offers in about 30 days and a $60,000 raise",
  },
  {
    id: "hr-executive", name: "HR Executive", role: "Confidential", img: "/testimonials/hr-executive.jpg",
    headline: "Don't waste your time or money on anything else!",
    body: "As a senior HR and Business Executive, I sit on the hiring side of the table. I have seen every kind of job-search advice from the receiving end. Most of it produces exactly what you would expect: more of the same applications in the same pile. JobHackers Global has created a robust playbook for the AI era. JHG helps you focus on what hiring managers actually respond to. It holds you accountable and helps you make AI work for you. My verdict is simple. If you are serious about finding your next role, don't settle for traditional outplacement or cookie-cutter coaches. Go straight to JHG.",
  },
  {
    id: "natalie", name: "Natalie Müller", flag: "🇩🇪", img: "/testimonials/natalie-muller.jpg",
    headline: "€22,000 Extra In Only 45 Days...",
    body: "I went on interviews with 8 companies and secured a job I really ❤️. I wholeheartedly recommend the JHG experience 🙏🏻🤩.",
    result: "€22,000 extra in 45 days",
  },
  {
    id: "carl", name: "Carl Berg", flag: "🇺🇸", role: "Production Manager, ex-military", img: "/testimonials/carl-berg.jpg",
    headline: "Mission accomplished after ONLY 27 days.",
    body: "I was transitioning out of the Army after 22 years. I did the transition classes early, hired a resume writer, applied for 76 jobs, sent 500+ resumes, and built a 1,200-person LinkedIn network. Zero offers. Then I joined JHG and started working with David. Twenty-seven days later, I secured one good offer. During the two-week delay before I started, three more offers arrived. That's the power of Force Multiplier Effect: the JobHacker resume, the Accountability sessions, the mockup interviews, the salary negotiation RPG, David's Mentoring and the Unblocking sessions... they all reinforce each other! Thanks again David.",
    result: "An offer after 27 days",
  },
  {
    id: "arash", name: "Arash Vakily", flag: "🇨🇦", role: "Mechanical Engineer", img: "/testimonials/arash-vakily.jpg",
    headline: "Hired for dream Job, after 1 year of struggle.",
    body: "Your guidance, practical exercises and feedback instilled the confidence I needed to push forward in my career.",
    result: "Hired for a dream job",
  },
  {
    id: "elsa", name: "Elsa Tortella", flag: "🇨🇦", role: "Financial Advisor", img: "/testimonials/elsa-tortella.jpg",
    headline: "My Best career decision ever.",
    body: "After my layoff I was in a very bad place. I'd read every networking book and went through outplacement, with no results. I lacked real tactics and a coach to keep me on track. Then I found David and Laurent… Step by step roadmap, real mentoring and community support, AI accelerators: I’ve never seen something like JHG! During the program, I refused one tactic because it felt uncomfortable; David threatened to refund my tuition rather than let me skip it. I did it, and it got me in front of a hiring manager who said: 'I don't know what I want you for yet, but I want you working here'. After many interview rehearsals, I aced the real thing with David’s $64,000 question. And it worked! The hiring manager created the job for me. I would recommend the JHG program in a heartbeat to anyone really serious to get a new fulfilling job.",
  },
  {
    id: "daria", name: "Daria Pinchuk", flag: "🇦🇺", img: "/testimonials/daria-pinchuk.jpg",
    headline: "Jobless for 8 months, hired in about 30 days.",
    body: "Outstanding support from the Mentors and the community, robust process and tools... that deliver real results💎!",
    result: "Hired in about 30 days",
  },
  {
    id: "kevin", name: "Kevin Boezennec", flag: "🇸🇬", role: "Business Transformation", img: "/testimonials/kevin-boezennec.jpg",
    headline: "I retake the program every time I need it.",
    body: "Job Hackers Global enabled me to pivot from Product Design to Business Transformation... with a +40% salary increase this past year.",
    result: "+40% salary increase",
  },
  {
    id: "banking-executive", name: "Banking Executive", role: "Confidential", img: "/testimonials/banking-executive.jpg",
    headline: "My JobHacker Resume got me an interview 80% of the time.",
    body: "I found myself unemployed in my 50s for the first time, asking myself ‘who will hire someone my age?’ Employer-paid outplacement taught me nothing new. A year and hundreds of resumes later, I was no further ahead. Then I found David Perry. He warned me the JHG program would be full-time and uncomfortable. 'The herd is heading north,' he said, 'so I'm sending you south.' With JHG I sent just 10 well-targeted resumes and got 8 responses from actual hiring authorities. By week Four, I received my First offer. By week Six, I had competing offers and accepted a Senior Vice President role that exceeded my expectations. I’d like to express my thanks to coach David Perry and the entire Job Hackers Global Team. Not only did I get a job faster than I could have ever expected, but this experience has made me an even better Senior Executive.",
  },
  {
    id: "mohamed", name: "Mohamed Magdy", flag: "🇪🇬", img: "/testimonials/mohamed-magdy.jpg",
    headline: "Cracking the hidden Job Market was the key for me",
    body: "Instead of singing David’s praises, I’d like share one of the responses I received from the COO of an important Technology Company I targeted: “Thanks for sending me your very nice open application letter + coffee invitation. Really was amused by your approach – the most original I ever received. And yes, let’s have this coffee soon. Do you have any availability during the second week of June? Let me know a few dates that work for you, and we can get something scheduled. Also, send me your resume in a digital format – I want to share it with some of my colleagues across MEA.” I definitely recommend JHG to job seekers seeking proven hacks and creative ways to meet decision makers and secure their dream job.",
  },
  {
    id: "robert", name: "Robert Cubbage", flag: "🇺🇸", role: "Telco Expert", img: "/testimonials/robert-cubbage.jpg",
    headline: "50+, out of work for almost a year, I landed a job in 7 weeks.",
    body: "I was convinced that age discrimination was working against me. Once JHG started I was too busy taking action to worry about it. My confidence grew every week. It isn't one tactic that works; it's the combination. They call it the Force Multiplier Effect. I started to get interviews more often and landed a job I love fast. I have a better pay than before, in a role that lets me grow. Thanks to David, my “true drill instructor.”",
    result: "Landed a job in 7 weeks",
  },
  {
    id: "heidi", name: "Heidi Keivan Antonietti", flag: "🇺🇸", role: "Medical Sales Consultant", img: "/testimonials/heidi-keivan-antonietti.jpg",
    headline: "I wish I'd found David Perry sooner.",
    body: "After downsizing, I'd been looking for over a year with little success. Money was tight and my family doubted Career Coaching was worth it. My investment in JHG was priceless: I secured 5 legitimate offers during the programme. I have met very few people in my lifetime that stand out as a true professional in their field like David and Laurent. There is indeed a hidden job market out there but it’s like this “A” list party you always hear about but can never get invited to. Well I’m living proof that you can get it ;-)",
    result: "5 offers during the programme",
  },
];
