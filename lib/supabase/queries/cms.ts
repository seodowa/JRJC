import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/utils/supabase/public";
import { CMSContent } from "@/types/cms";

export { type CMSContent };
export const CMS_CACHE_TAG = "cms-content";

const fetchAllCMSContentCached = unstable_cache(
    async (): Promise<CMSContent[]> => {
        const supabase = createPublicClient();
        const { data, error } = await supabase
            .from("cms_content")
            .select("section, key, value, image_url");

        if (error) {
            console.error("Error fetching CMS content:", error);
            return [];
        }

        return data || [];
    },
    ["cms-content-all"],
    { tags: [CMS_CACHE_TAG], revalidate: 300 }
);

const getAllCMSContent = cache(fetchAllCMSContentCached);

export async function fetchCMSContent(section?: string): Promise<CMSContent[]> {
    const content = await getAllCMSContent();
    if (!section) return content;
    return content.filter((item) => item.section === section);
}

export async function fetchCMSContentMap(section?: string): Promise<Record<string, CMSContent>> {
    const content = await fetchCMSContent(section);
    const map: Record<string, CMSContent> = {};
    content.forEach((item) => {
        map[item.key] = item;
    });
    return map;
}
