export interface TopCompany {
  id: string;
  name: string;
  domain: string;
  careersUrl: string;
  tagline: string;
  rating?: number;
  reviewCount?: string;
}

export const TOP_COMPANIES: TopCompany[] = [
  {
    id: 'infosys',
    name: 'Infosys',
    domain: 'infosys.com',
    careersUrl: 'https://www.infosys.com/careers/',
    tagline: 'Navigate your next with global digital services and consulting.',
  },
  {
    id: 'tcs',
    name: 'TCS',
    domain: 'tcs.com',
    careersUrl: 'https://www.tcs.com/careers',
    tagline: 'Building on belief across IT services, consulting, and business solutions.',
  },
  {
    id: 'wipro',
    name: 'Wipro',
    domain: 'wipro.com',
    careersUrl: 'https://careers.wipro.com/',
    tagline: 'Technology services and consulting for cloud, AI, and engineering.',
  },
  {
    id: 'persistent',
    name: 'Persistent',
    domain: 'persistent.com',
    careersUrl: 'https://www.persistent.com/careers/',
    tagline: 'Trusted digital engineering and enterprise modernization partner.',
  },
  {
    id: 'zs',
    name: 'ZS',
    domain: 'zs.com',
    careersUrl: 'https://www.zs.com/careers',
    tagline: 'Management consulting and technology focused on data-driven impact.',
  },
  {
    id: 'cardinal-health',
    name: 'Cardinal Health',
    domain: 'cardinalhealth.com',
    careersUrl: 'https://jobs.cardinalhealth.com/',
    tagline: 'Healthcare services and products improving patient care worldwide.',
  },
  {
    id: 'reliance-retail',
    name: 'Reliance Retail',
    domain: 'relianceretail.com',
    careersUrl: 'https://relianceretail.com/careers.html',
    tagline: 'Building large-scale commerce, supply chain, and consumer tech.',
  },
  {
    id: 'accenture',
    name: 'Accenture',
    domain: 'accenture.com',
    careersUrl: 'https://www.accenture.com/in-en/careers',
    tagline: 'Global professional services in cloud, data, and AI transformation.',
  },
  {
    id: 'capgemini',
    name: 'Capgemini',
    domain: 'capgemini.com',
    careersUrl: 'https://www.capgemini.com/in-en/careers/',
    tagline: 'Partnering with companies to transform and manage their business.',
  },
  {
    id: 'zoho',
    name: 'Zoho',
    domain: 'zoho.com',
    careersUrl: 'https://www.zoho.com/careers/',
    tagline: 'Unique and powerful suite of software to run an entire business.',
  },
  {
    id: 'freshworks',
    name: 'Freshworks',
    domain: 'freshworks.com',
    careersUrl: 'https://www.freshworks.com/company/careers/',
    tagline: 'Modern SaaS products for customer support, IT, and CRM.',
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    domain: 'razorpay.com',
    careersUrl: 'https://razorpay.com/jobs/',
    tagline: 'Full-stack financial solutions and payment infrastructure for India.',
  },
  {
    id: 'hcltech',
    name: 'HCLTech',
    domain: 'hcltech.com',
    careersUrl: 'https://www.hcltech.com/careers',
    tagline: 'Supercharging progress across digital, engineering, and cloud.',
  },
  {
    id: 'cognizant',
    name: 'Cognizant',
    domain: 'cognizant.com',
    careersUrl: 'https://careers.cognizant.com/india-en/',
    tagline: 'Engineering modern businesses with AI, cloud, and software.',
  },
];
