import { CatalogSpotlightSection } from '../components/home/CatalogSpotlightSection.jsx';
import { HeroSection } from '../components/home/HeroSection.jsx';
import { ShowcaseSection } from '../components/home/ShowcaseSection.jsx';

export function HomePage() {
  return (
    <>
      <HeroSection />
      <ShowcaseSection />
      <CatalogSpotlightSection />
    </>
  );
}
