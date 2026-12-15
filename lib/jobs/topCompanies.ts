export interface TopCompany {
  id: string;
  name: string;
  domain: string;
  tagline: string;
  rating?: number;
  reviewCount?: string;
}

export const TOP_COMPANIES: TopCompany[] = [
  {
    id: 'infosys',
    name: 'Infosys',
    domain: 'infosys.com',
    tagline: 'Navigate your next with global digital services and consulting.',
  },
  {
    id: 'tcs',
    name: 'TCS',
    domain: 'tcs.com',
    tagline: 'Building on belief across IT services, consulting, and business solutions.',
  },
  {
    id: 'wipro',
    name: 'Wipro',
    domain: 'wipro.com',
    tagline: 'Technology services and consulting for cloud, AI, and engineering.',
  },
  {
    id: 'persistent',
    name: 'Persistent',
    domain: 'persistent.com',
    tagline: 'Trusted digital engineering and enterprise modernization partner.',
  },
  {
    id: 'zs',
    name: 'ZS',
    domain: 'zs.com',
    tagline: 'Management consulting and technology focused on data-driven impact.',
  },
  {
    id: 'cardinal-health',
    name: 'Cardinal Health',
    domain: 'cardinalhealth.com',
    tagline: 'Healthcare services and products improving patient care worldwide.',
  },
  {
    id: 'reliance-retail',
    name: 'Reliance Retail',
    domain: 'relianceretail.com',
    tagline: 'Building large-scale commerce, supply chain, and consumer tech.',
  },
  {
    id: 'accenture',
    name: 'Accenture',
    domain: 'accenture.com',
    tagline: 'Global professional services in cloud, data, and AI transformation.',
  },
  {
    id: 'capgemini',
    name: 'Capgemini',
    domain: 'capgemini.com',
    tagline: 'Partnering with companies to transform and manage their business.',
  },
  {
    id: 'zoho',
    name: 'Zoho',
    domain: 'zoho.com',
    tagline: 'Unique and powerful suite of software to run an entire business.',
  },
  {
    id: 'freshworks',
    name: 'Freshworks',
    domain: 'freshworks.com',
    tagline: 'Modern SaaS products for customer support, IT, and CRM.',
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    domain: 'razorpay.com',
    tagline: 'Full-stack financial solutions and payment infrastructure for India.',
  },
  {
    id: 'hcltech',
    name: 'HCLTech',
    domain: 'hcltech.com',
    tagline: 'Supercharging progress across digital, engineering, and cloud.',
  },
  {
    id: 'cognizant',
    name: 'Cognizant',
    domain: 'cognizant.com',
    tagline: 'Engineering modern businesses with AI, cloud, and software.',
  },
];
