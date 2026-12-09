import { SiteInformationPage } from '@/components/SiteInformationPage';
import { fetchSiteContent } from '@/lib/site-content-server';

export async function generateMetadata() {
  const { content } = await fetchSiteContent();
  return { title: content.pages['teslimat-ve-iade'].title + ' | ' + content.brandName };
}

export default function InformationPage() {
  return <SiteInformationPage page="teslimat-ve-iade" />;
}

