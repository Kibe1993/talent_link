"use client";

import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowRight, BriefcaseBusiness, ChevronLeft, ChevronRight, GraduationCap, House, Truck, Wrench } from "lucide-react";

type Category = { id: string; title: string; blurb: string; fields: { name: string; rate: string }[] };
type ClassNames = {
  carousel: string;
  viewport: string;
  track: string;
  tile: string;
  number: string;
  content: string;
  fields: string;
  field: string;
  fieldRate: string;
  explore: string;
  controls: string;
  arrow: string;
  dots: string;
  dot: string;
  dotActive: string;
  srOnly: string;
};

type Props = { categories: Category[]; images: Record<string, string>; classNames: ClassNames };

const icons = { artisans: Wrench, professionals: GraduationCap, informal: House, side: Truck } as const;

export function CategoryCarousel({ categories, images, classNames }: Props) {
  const [viewportRef, api] = useEmblaCarousel({ align: "start", containScroll: "trimSnaps", slidesToScroll: 1 });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const snapCount = api?.scrollSnapList().length ?? 1;

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setSelectedIndex(api.selectedScrollSnap());
    api.on("select", onSelect);
    api.on("reInit", onSelect);
    return () => {
      api.off("select", onSelect);
      api.off("reInit", onSelect);
    };
  }, [api]);

  const scrollTo = useCallback((index: number) => api?.scrollTo(index), [api]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!api) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      api.scrollPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      api.scrollNext();
    }
  };

  return (
    <div className={classNames.carousel}>
      <div
        ref={viewportRef}
        className={classNames.viewport}
        role="region"
        aria-label="Talent categories"
        aria-roledescription="carousel"
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        <div className={classNames.track}>
          {categories.map((category, index) => {
            const Icon = icons[category.id as keyof typeof icons] ?? BriefcaseBusiness;
            return (
              <article
                key={category.id}
                className={classNames.tile}
                style={{ backgroundImage: `linear-gradient(180deg, transparent 24%, color-mix(in srgb, var(--color-primary-dark) 94%, transparent)), url('${images[category.id]}')` }}
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${categories.length}: ${category.title}`}
              >
                <span className={classNames.number}>0{index + 1}</span>
                <div className={classNames.content}>
                  <Icon size={22} aria-hidden="true" />
                  <h3>{category.title}</h3>
                  <p>{category.blurb}</p>
                  <div className={classNames.fields}>
                    {category.fields.map((field) => (
                      <Link key={field.name} href={`/hire?category=${category.id}&field=${encodeURIComponent(field.name)}`} className={classNames.field}>
                        <span>{field.name}</span><small className={classNames.fieldRate}>{field.rate}</small>
                      </Link>
                    ))}
                  </div>
                  <Link className={classNames.explore} href={`/hire?category=${category.id}`} aria-label={`Browse ${category.title}`}>
                    Explore <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <div className={classNames.controls}>
        <button type="button" className={classNames.arrow} onClick={() => api?.scrollPrev()} disabled={!api?.canScrollPrev()} aria-label="Previous category">
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <div className={classNames.dots} aria-label="Choose a category slide">
          {Array.from({ length: snapCount }, (_, index) => (
            <button
              key={index}
              type="button"
              className={index === selectedIndex ? `${classNames.dot} ${classNames.dotActive}` : classNames.dot}
              onClick={() => scrollTo(index)}
              aria-label={`Go to category slide ${index + 1}`}
              aria-pressed={index === selectedIndex}
            />
          ))}
        </div>
        <button type="button" className={classNames.arrow} onClick={() => api?.scrollNext()} disabled={!api?.canScrollNext()} aria-label="Next category">
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <span className={classNames.srOnly} aria-live="polite">Slide {selectedIndex + 1} of {snapCount}</span>
      </div>
    </div>
  );
}
