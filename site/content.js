// Everything Vincent's current site says, word for word, in one place.
// The page is built from this file, so the words only ever live here.

export const site = {
  title: "Vincent Schomaker's Portfolio",
  first: 'Vincent',
  last: 'Schomaker',
  name: 'Vincent Schomaker',
  tagline: 'Designing, manufacturing and optimising products and processes with an interdisciplinary background.',
  nav: ['About', 'Projects', 'Contact'],
  footer: 'Vincent Schomaker · 2026',
};

export const about = {
  title: 'The person behind the projects.',
  paragraphs: [
    "I'm a rising senior at Northwestern University pursuing a combined BS/MS in MechE in Advanced Manufacturing (MS) Manufacturing and Design Engineering (BS) and a minor in Economics (BS) with a passion for the automotive industry. I enjoy multi-disciplinary work, and am adept at connecting economics and engineering to better justify decisions. Problem solving and adaptability underscore everything I do; whether I'm working on commercial products or student projects, breaking down complex challenges into more manageable chunks allows me find more effective and performative solutions.",
    'Outside of the classroom, I enjoy traveling, skiing, long drives and tinkering with cars! I hope to innovate and contribute to the manufacturing industry!',
  ],
};

export const contact = {
  label: 'Get In Touch',
  title: "Let's connect.",
  role: 'Manufacturing Engineer and Economist',
  intro: "I'm currently open to internship and full time opportunities, research collaborations, and interesting projects. Whether you have a question or just want to say hello — my inbox is always open.",
  emailLabel: 'Email',
  email: 'schomakervincent@gmail.com',
  linkedinLabel: 'LinkedIn',
  linkedin: { label: 'linkedin.com/in/vincentschomaker', href: 'https://www.linkedin.com/in/vincentschomaker' },
  photo: { src: 'vincent.jpg', w: 1200, h: 1214, alt: 'Portrait of Vincent Schomaker' },
};

export const projectsTitle = 'Selected Projects.';

const p = (text) => ({ type: 'p', text });
const h = (text) => ({ type: 'h', text });
const img = (src, w, hgt, alt) => ({ type: 'img', src, w, h: hgt, alt });

// Same order as the current site.
export const projects = [
  {
    id: 'scrubbing-tool',
    tag: 'Engine Manufacturing',
    title: 'Adjustable Cylinder Scrubbing Tool',
    line: 'First of its kind',
    cover: { src: 'ln-head.jpg', w: 1800, h: 1350, alt: 'A gloved hand porting an air-cooled cylinder head with a die grinder' },
    meta: { 'Tech Stack': 'CAD · 3D Printing · DFM · User-centred Design', 'My Role': 'Engineering Intern', Duration: 'Summer 2024', Status: 'Commercialised' },
    body: [
      p('In my first college summer I interned at LN Engineering, an aftermarket manufacturer of high-end road and racing Porsche parts. Surrounded by ex-racing engineers and precision machining equipment up to a 5-axis CNC, I developed SOP and took initiative to improve a bottleneck process.'),
      h('Bottleneck'),
      p('Cylinder scrubbing improves bore lubrication and is essential in racing applications, but it was being done with a tool that was hard to use, demanded constant operator effort and took tens of minutes to adjust between bore sizes. Through iterative design and 3D-printed prototypes to test materials, I developed a new tool that addressed all three. Adjustability let a single tool fit many bore sizes, while a specialised spring and a flexible coupling applied constant, even pressure to measurably improve performance.'),
      { type: 'video', src: 'scrub-tool.mp4', poster: 'scrub-tool.jpg', w: 640, h: 360, alt: 'The scrubbing tool running in an engine block, driven by a cordless drill' },
      h('Results'),
      p("The result cut operating time by 50%, reduced changeover from tens of minutes to a few seconds, and dropped cost of the tool by a factor of four — enough that it is now commercialised and sold on the company's website. I also incorporated learnings from University courses focues on user-centred design, improving the useability and comfort of the tool, which could be used by operators for multiple hours per day. My findings from testing were validated and presented before a board of AERA Engine Builder's Association. Before I left, I also laid the groundwork to automate the process entirely, as well as making final optimisations to the production and sourcing process."),
    ],
  },
  {
    id: 'formula-sae',
    tag: 'Student Leadership',
    title: 'Formula SAE',
    line: 'Formula Society of Automotive Engineers - Aerodynamics Subteam',
    cover: { src: 'fsae-tufts.jpg', w: 696, h: 454, alt: 'Rear wing and bodywork of the race car covered in magenta yarn tufts for a flow test' },
    meta: { 'Tech Stack': 'ANSYS Fluent · Solidworks · Carbon Fibre', 'My Role': 'Engineer & Team Lead', Duration: 'Since 2023', Status: 'Ongoing' },
    body: [
      p("Even before I had started applying for university, Formula SAE had already been something I had in mind. I wanted to use it as an oportunity to learn something my degree wouldn't, and the aerodynamics subteam, with its carbon fibre manufacturing and advanced CFD simulations, stood out. In the three years I have been on the team, I have developed new skills in CAD and especially ANSYS Fluent, working through many 2D and 3D simulations while learning the intricacies of fluid dynamics. I worked on projects including the rear wing, diffusor and DRS."),
      img('fsae-cfd.jpg', 723, 468, 'CFD velocity plot of a multi-element wing section'),
      h('Leadership and Manufacturing'),
      p('On the manufacturing side, I learned to machine the moulds on CNC, lay up carbon fibre and cure it in a (homemade) oven. This past year I also took on a leadership role, guiding junior members through the design and manufacture process of the diffusor — assigning tasks, supporting their work and learning how to foster a good team environment.'),
      img('fsae-grind.jpg', 1107, 830, 'Cutting a panel with an angle grinder at night'),
      h('Challenges'),
      p("The biggest challenges were making forward looking design decisions. While something could work in CFD simulations and be within the rules, manufacturing limitations and differences between the CAD and real life had to be accounted for throughout the entire design process. Even small mistakes could propagate throughout many different aspects, and hence special attention was taken to make sure what worked in CAD worked in real life. Another challenge was being part of developing a validation process, which had not been done before at my school's team. This included designing validation equipment, tests and informing data collection and aggregation. The aerodynamics packaging has met design specifications to achieve the desired lift and drag values in order to improve the laptimes of the car."),
      img('fsae-team.jpg', 1615, 1298, 'The Northwestern Formula SAE team around car 112'),
    ],
  },
  {
    id: 'ingenics',
    tag: 'Process Optimization',
    title: 'Ingenics Consulting',
    line: 'Optimising production lines, layouts & strategy',
    cover: { src: 'ingenics-hall.jpg', w: 2000, h: 1156, alt: 'A dark blue roadster on display in a bright, glass-walled hall' },
    meta: { 'Tech Stack': 'Process Optimisation · Supply Chain · Product Strategy', 'My Role': 'Consulting Intern', Duration: 'Summer 2025', Status: 'Completed' },
    body: [
      { type: 'note', text: 'Please note: Certain information has been omitted due to confidentiality obligations and company policy.' },
      p('In the summer of 2025 I interned at Ingenics, a German engineering consultancy specialising in the automotive and aerospace sectors. It was my first exposure to manufacturing from the top down, and it reshaped how I think about what makes an operation efficient and how to look at a specific process in the big picture of the final product.'),
      img('ingenics-yard.jpg', 1339, 752, 'A row of yellow construction machines parked in a yard'),
      h('Process Optimisation'),
      p('My work centred on process optimisation — improving production lines and plant layouts — alongside projects in packaging, supply chain and product strategy. This included extensive research on critical processes and workflows to arrive at a well-informed actionable plan. Working with major players in each industry, I saw how decisions at the plant level ripple through cost, throughput and quality. In particular, I developed a production line, considering lean principles and optimising for a short takt time and developed a revised layout on a factory floor to accommodate new equipment and a completely new process.'),
      h('Client Facing'),
      p('Just as valuable was watching how senior consultants work: how they scope a problem, communicate with clients and deliver under pressure. Collaborating closely with the team sharpened my own communication skills and showed me how much effective teamwork drives results in this industry.'),
    ],
  },
  {
    id: 'injection-moulding',
    tag: 'Manufacturing',
    title: 'Injection Moulding',
    line: 'Developing product, tooling and process',
    cover: { src: 'mould-cars.jpg', w: 1900, h: 1425, alt: 'Twenty injection-moulded toy race cars in swirled colours on a workbench' },
    meta: { 'Tech Stack': 'Siemens NX · Haas Mini Mill · CAM · DFM · Polypropylene', 'My Role': 'Engineer & Machinist', Duration: '1 Quarter', Status: 'Completed' },
    body: [
      p("Tasked with the freedom to injection mould anything we wanted, my team and I's shared passion for Formula 1 racing led us to create a toy racecar. I had always wondered how the toys I played for endless hours were made, and this gave me a great opportunity to walk through the entire process, from designing the parts to final injection moulding!"),
      h('Modelling'),
      p("We modelled everything in Siemens NX, following Design For Manufacturing (DFM) principles, keeping wall thickness uniform, adding a 2° draft and rounding all edges. Our most consequential decision was the parting line: Because we wanted to manufacture the wheels separately, mounting pins for the interference fit required the parting line to pass through them. The pins and wheels were sized such that the interference fit produced a design stress of half of polypropylene's yield stress. With this parting line, we optimised the rest of our design by meeting major horizontal surfaces at the line to ease ejection and hid the gates at the pins so they aren't visible on the final part."),
      img('mould-profile.webp', 1529, 273, 'CAD side view of the toy race car with the parting line running through the wheel pins'),
      h('Computer Aided Manufacturing (CAM)'),
      p("Next, we designed the toolpaths to machine the stock down into our four moulds. We used tools sized to the feature being cut — from 3/4\" end mills for bulk removal to 1/16\" for the car's intricate details — and varied operation types to minimise machining time while resulting in a good finish on critical surfaces.Vents were added to let gases escape and prevent defects, and final machining, ran on Haas Super Mini Mills, took around 6 hours in total."),
      { type: 'grid', items: [
        img('mould-a.jpg', 345, 249, 'Machined aluminium mould half for the wheels'),
        img('mould-b.jpg', 345, 259, 'Machined aluminium mould half with four wheel cores'),
        img('mould-c.jpg', 345, 283, 'Machined aluminium mould half for the car body, with gates and vents'),
        img('mould-d.jpg', 345, 312, 'Machined aluminium mould half for the underside of the car body'),
      ] },
      h('Manual Injection Moulding'),
      p('With the moulds mounted, our first runs at default parameters produced short shots; raising the melt temperature and injection time then introduced flash, so we iterated until the parameters gave consistent results. Despite inconsistent shot volumes from a faulty machine, we finished with 24 complete cars. A metrology study of the best 20 using calipers and a micrometer confirmed all parts ran about 1.5% smaller than the CAD — a shrinkage we had accounted for.'),
      img('mould-chart.jpg', 633, 380, 'Chart of car body length for each of the 20 measured parts, against the specification limits'),
      h('Conclusion'),
      p('We were happy with the outcome of our first attempt. Seeing the cars we designed in NX come out as tangible, functional parts was hugely rewarding. The main defect was warping along the longer, flatter sections, caused by irregular cooling: thicker regions held heat longer and the two halves contacted different amounts of plastic, producing uneven shrinkage. Next time we would add cooling channels and experiment with longer hold times. There is plenty to improve, but the project gave us a hands-on understanding of how design decisions ripple through every stage of manufacturing — and we left with a finished product and a great souvenir.'),
      img('mould-car.jpg', 604, 416, 'One finished toy race car in dark swirled plastic'),
    ],
  },
  // The two class projects. Their text is a first draft for Vincent to correct; every
  // { type: 'draft' } line shows that on the page and has to go before the site is live.
  {
    id: 'cyclone-separator',
    tag: 'Advanced Manufacturing',
    title: 'Binder Jetted Cyclone Separator',
    line: 'Redesigning a gas-liquid separator for metal 3D printing',
    cover: { src: 'cyclone-section.webp', w: 1307, h: 1359, alt: 'CAD section through the redesigned separator, showing the swirl vanes and the rounded ring' },
    meta: { 'Tech Stack': 'Metal Binder Jetting · DFAM · CAD · FEA · Cost Modelling', 'My Role': 'Engineer, team of six', Duration: '1 Quarter', Status: 'Completed' },
    body: [
      { type: 'draft', text: 'Draft text based on the ME 495 slides. Please correct it.' },
      p('An axial-flow cyclone separator takes liquid out of a gas stream without any moving parts. Fixed vanes make the gas spin, the droplets are thrown against the wall and drain away, and the clean gas carries straight on.'),
      h('Why print it'),
      p('The curved vanes and rounded channels inside are hard to cast or weld. Binder jetting builds them in stainless steel without any tooling, so the geometry can be tuned for each customer.'),
      img('cyclone-section.webp', 1307, 1359, 'CAD section through the redesigned separator, showing the swirl vanes and the rounded ring'),
      h('Designing for the process'),
      p('We shortened the separator ring, used fewer and thicker supports, added ribs against warping, thickened the walls, rounded the interior channels and moved the inner struts up.'),
      { type: 'grid', items: [
        img('cyclone-top.webp', 1066, 1057, 'CAD top view looking down onto the swirl vanes'),
        img('cyclone-side.webp', 1030, 1192, 'CAD side view of the separator with its supports and base plate'),
      ] },
      h('Testing and business case'),
      p('We printed a small version, tested it with a shop vac and checked the design with finite element analysis. Then we compared binder jetting with sand casting and with welded sheet metal. My part was costing the sheet metal version and showing what better geometry is worth to a customer.'),
    ],
  },
  {
    id: 'bionic-wrench',
    tag: 'Design for Manufacturing',
    title: 'Bionic Wrench Assembly',
    line: 'A one-person assembly process with 3D-printed fixtures',
    cover: { src: 'wrench-fixture-jaw.webp', w: 1400, h: 1219, alt: 'CAD model of the fixture that holds the six jaws for riveting' },
    meta: { 'Tech Stack': 'CAD · 3D Printing · Machining · Metrology · Lean', 'My Role': 'Engineer, team of two', Duration: '10 weeks', Status: 'Completed' },
    body: [
      { type: 'draft', text: 'Draft text based on the DSGN 386 report. Please correct it.' },
      p('We took a LoggerHead Tools Bionic Wrench apart and worked out how one person could put it together again, quickly and the same way every time. It is held together by rivets: two inner plates, two outer plates, six jaws, two spacers and a spring.'),
      h('Reverse engineering'),
      p('We measured every part with an optical comparator, a micrometer, callipers and gauge blocks, and marked each dimension green, yellow or red by how tightly it has to be held. Laser-cut arms let us check the shapes before anything else was made.'),
      { type: 'grid', items: [
        img('wrench-arm-outer.webp', 389, 869, 'Laser-cut test piece of the outer arm with six slots for the jaws'),
        img('wrench-arm-inner.webp', 394, 743, 'Laser-cut test piece of the inner arm with curved slots'),
      ] },
      h('Fixtures'),
      p('We designed three 3D-printed fixtures, for the inner arms, the outer arms and the jaws, and a standoff. Steel dowel pins, turned to length, line the rivets up with the riveter. Each fixture goes on top of the loose parts and the whole stack is flipped over, ready to rivet.'),
      { type: 'grid', items: [
        img('wrench-fixture-inner.webp', 1400, 983, 'CAD model of the inner arm fixture'),
        img('wrench-fixture-outer.webp', 1400, 971, 'CAD model of the outer arm fixture'),
        img('wrench-fixture-jaw.webp', 1400, 1219, 'CAD model of the jaw fixture'),
        img('wrench-standoff.webp', 767, 577, 'CAD model of the standoff'),
      ] },
      h('One-person assembly'),
      p('The order is inner plates, outer plates and spacers, jaws, then the spring. In a 30-minute trial, one wrench took 201 seconds on average.'),
      img('wrench-journey.webp', 1379, 712, 'Journey map of the assembly, from raw material to finished wrench'),
      h('Scaling up'),
      p('From there we planned a line for one million wrenches a year, with a value stream map and a balanced floor layout.'),
      { type: 'grid', items: [
        img('wrench-stream.webp', 1379, 752, 'Value stream map of the wrench production line'),
        img('wrench-floor.webp', 1379, 635, 'Floor layout with four stations: inner arms, outer arms, jaws and springs'),
      ] },
    ],
  },
];

// The cylinder each project sits in, and the order a flat six fires them.
export const cylinders = ['scrubbing-tool', 'formula-sae', 'ingenics', 'injection-moulding', 'cyclone-separator', 'bionic-wrench'];
export const firing = [1, 6, 2, 4, 3, 5];

export const byId = Object.fromEntries(projects.map((x) => [x.id, x]));
