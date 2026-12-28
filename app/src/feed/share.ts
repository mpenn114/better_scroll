import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { toast } from '../components/toast';
import type { FeedItem } from '../lib/types';

export async function shareItem(item: FeedItem): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) await Share.share({ title: item.title, url: item.url });
    else if (navigator.share) await navigator.share({ title: item.title, url: item.url });
    else {
      await navigator.clipboard.writeText(item.url);
      toast('Link copied');
    }
  } catch {
    /* dismissed by the user */
  }
}
