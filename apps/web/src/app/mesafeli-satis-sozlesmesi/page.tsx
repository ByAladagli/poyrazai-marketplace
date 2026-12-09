import { SiteInformationPage } from '@/components/SiteInformationPage';
import { fetchSiteContent } from '@/lib/site-content-server';

export async function generateMetadata() {
  const { content } = await fetchSiteContent();
  return { title: content.pages['mesafeli-satis-sozlesmesi'].title + ' | ' + content.brandName };
}

export default function InformationPage() {
  return <SiteInformationPage page="mesafeli-satis-sozlesmesi" />;
}

