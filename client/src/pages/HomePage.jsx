import { CatalogSpotlightSection } from '../components/home/CatalogSpotlightSection.jsx';
import { HeroSection } from '../components/home/HeroSection.jsx';
import { ServicesScrollSection } from '../components/home/ServicesScrollSection.jsx';
import { ShowcaseSection } from '../components/home/ShowcaseSection.jsx';
import { WorkflowSection } from '../components/home/WorkflowSection.jsx';

export function HomePage() {
  return (
    <>
      <HeroSection />
      <ShowcaseSection />
      <CatalogSpotlightSection />
      <WorkflowSection />
      <ServicesScrollSection />
    </>
  );
}
