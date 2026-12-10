import { API_BASE_URL } from '../config';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SEO } from '../components/SEO';
import { getOptimizedImageUrl, getResponsiveSrcSet } from '../lib/image';

export function CollectionsPage() {
  const [collections, setCollections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE_URL}/api/collections?limit=1000`)
      .then(res => res.json())
      .then(data => {
        const collectionsData = Array.isArray(data) ? data : data?.docs || [];
        setCollections(collectionsData);
        setLoading(false);
      })
      .catch(err => {
        console.warn('Could not fetch collections (possibly dev server restart):', err.message);
        setLoading(false);
      });
  }, []);

  return (
    <>
      <SEO
        title="精選系列 Collection | MiniStyleCards"
        description="探索 MiniStyleCards 精選喜帖與婚禮設計系列，包含簡約時尚、浪漫花卉、婚紗照片與似顏繪等多元風格。"
        url="https://www.ministylecards.com/collections"
        canonicalUrl="https://www.ministylecards.com/collections"
      />
      <div className="pt-32 pb-24 px-4 md:px-12 max-w-6xl mx-auto min-h-screen">
      <div className="mb-8 border-b border-gray-200 pb-4">
        <h1 className="text-[13px] font-medium tracking-widest text-gray-500 uppercase">
          COLLECTION / 精選系列
        </h1>
      </div>

      {/* Grid container */}
      {loading ? (
        <div className="text-center py-20 text-gray-400">載入中...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 md:grid-rows-2 gap-4 md:gap-6 md:h-[500px] lg:h-[600px]">
          {collections.map((collection, index) => {
            let className = 'md:col-span-1 md:row-span-1 h-[250px] md:h-auto';
            if (index === 0) className = 'md:col-span-2 md:row-span-1 h-[250px] md:h-auto';
            if (index === 2) className = 'md:col-span-1 md:row-span-2 h-[350px] md:h-auto';
            if (index === 3) className = 'md:col-span-2 md:row-span-1 h-[250px] md:h-auto';
            
            const image = collection.cover_image ? `https://admin.ministylecards.com${collection.cover_image}` : 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80';

            return (
              <Link
                key={collection.slug}
                to={`/collections/${collection.slug}`}
                className={`group relative rounded-xl overflow-hidden flex flex-col ${className}`}
              >
                <div className="relative flex-1 overflow-hidden bg-gray-100 rounded-xl">
                  <img
                    loading={index < 2 ? "eager" : "lazy"}
                    decoding="async"
                    src={getOptimizedImageUrl(image, 720, 78)}
                    srcSet={getResponsiveSrcSet(image, [480, 720, 1080], 78)}
                    sizes="(max-width: 768px) 92vw, 50vw"
                    alt={collection.cover_image_alt || collection.title}
                    onError={(e) => {
                      if (e.currentTarget.src !== image) {
                        e.currentTarget.removeAttribute('srcset');
                        e.currentTarget.src = image;
                      }
                    }}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                </div>
                
                {/* Text content */}
                <div className="pt-4 pb-2 z-10 w-full bg-transparent">
                  <h2 className="text-xl md:text-2xl font-serif text-gray-900 mb-1 italic">
                    {collection.title}
                  </h2>
                  {collection.description && (
                    <p className="text-[13px] md:text-[14px] text-gray-500 mb-3 font-sans tracking-wide truncate">
                      {collection.description}
                    </p>
                  )}
                  <div className="text-[12px] md:text-[13px] text-[#8b4e36] font-medium tracking-widest flex items-center gap-1 group-hover:gap-2 transition-all">
                    探索系列 <span>→</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
    </>
  );
}
