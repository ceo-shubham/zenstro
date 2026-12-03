/* Public configuration only.
   Never put private API tokens in this file. */
window.ZENSTRO_CONFIG = {
  githubUsername: "ceo-shubham",
  instagramUrl: "https://www.instagram.com/ceo_shubham/",
  linkedinCompanyUrl: "https://www.linkedin.com/company/134694292",
  linkedinProfileUrl: "https://www.linkedin.com/in/ceo-shubham/",

  /* Authorized Admin Emails for Google Login (Admin Panel) */
  adminEmails: [
    "ceo.shubhampathak@gmail.com",
    "parpita2008@gmail.com"
  ],

  /* Sole Owner Email with exclusive access to zenstro.in and all-domain (.in + .space) controls */
  soleOwnerEmail: "ceo.shubhampathak@gmail.com",
  zenstroDomains: ["zenstro.space", "zenstro.in"],
 
  /* Google OAuth 2.0 Client ID for Google Identity Services */
  googleClientId: "193810371236-jli2ml7qh8qedqmat8o0hrms8uavhr6s.apps.googleusercontent.com",

  /* Admin Notification Email:
     When an inquiry is submitted, an automated email notification is sent to this address. */
  notificationEmail: "ceo.shubhampathak@gmail.com",

  /* Resend Email Configuration (Handled securely via Cloudflare Pages API / env.RESEND_API_KEY) */
  resendApiKey: "",
  resendFrom: "ZENSTRO Admin <admin@zenstro.space>",
  resendSubdomainFrom: "ZENSTRO Admin <admin@mail.zenstro.space>",

  /* Custom Formspree / Webhook endpoint (optional) */
  formspreeEndpoint: "",

  /* Registered Clients for Portal Access */
  clients: [
    {
      id: "easeyourfiling",
      name: "EaseYourFiling",
      tagline: "Corporate Filings, Taxation & Legal Compliance Suite",
      domain: "easeyourfiling.com",
      websiteUrl: "https://www.easeyourfiling.com",
      phone: "+91 62027 35213",
      businessEmails: [
        "official@easeyourfiling.com",
        "help@easeyourfiling.com",
        "info@easeyourfiling.com"
      ],
      authorizedEmails: [
        "official@easeyourfiling.com",
        "help@easeyourfiling.com",
        "info@easeyourfiling.com",
        "easeyourfiling@gmail.com",
        "csshrikantdubey@gmail.com"
      ]
    },
    {
      id: "zenstro",
      name: "ZENSTRO",
      tagline: "Digital Engineering Studio · Production Email Systems",
      domain: "zenstro.space",
      websiteUrl: "https://zenstro.space",
      logo: "logo.png",
      phone: "",
      forwardFrom: "send@zenstro.space",
      businessEmails: [
        "ceo@zenstro.space",
        "contact@zenstro.space",
        "admin@zenstro.space",
        "support@zenstro.space",
        "help@zenstro.space",
        "admin@mail.zenstro.space"
      ],
      authorizedEmails: [
        "official.zenstro@gmail.com",
        "admin@zenstro.space",
        "ceo@zenstro.space",
        "ceo.shubhampathak@gmail.com",
        "parpita2008@gmail.com"
      ]
    },
    {
      id: "zenstro-in",
      name: "ZENSTRO (.in)",
      tagline: "Digital Engineering Studio · zenstro.in Mail & Domain Hub",
      domain: "zenstro.in",
      websiteUrl: "https://zenstro.in",
      logo: "logo.png",
      phone: "",
      forwardFrom: "send@zenstro.in",
      restrictedToSoleOwner: true,
      businessEmails: [
        "ceo@zenstro.in",
        "contact@zenstro.in",
        "admin@zenstro.in",
        "support@zenstro.in",
        "help@zenstro.in",
        "admin@mail.zenstro.in"
      ],
      authorizedEmails: [
        "ceo.shubhampathak@gmail.com"
      ]
    }
  ]
};
