import { SiteInformationPage } from '@/components/SiteInformationPage';
import { fetchSiteContent } from '@/lib/site-content-server';

export async function generateMetadata() {
  const { content } = await fetchSiteContent();
  return { title: content.pages['gizlilik-politikasi'].title + ' | ' + content.brandName };
}

export default function InformationPage() {
  return <SiteInformationPage page="gizlilik-politikasi" />;
}

