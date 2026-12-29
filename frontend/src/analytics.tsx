// src/analytics.js
import ReactGA from "react-ga4";

export const initGA = () => {
  const id = import.meta.env.VITE_GA_ID;
  if (id) ReactGA.initialize(id);
};

export const trackPageview = (path: string) => {
  if (import.meta.env.VITE_GA_ID) ReactGA.send({ hitType: "pageview", page: path });
};
export const trackEvent = (category: string, action: string, label: string) => {
  if (import.meta.env.VITE_GA_ID) ReactGA.event({
    category,
    action,
    label,
  });
};
