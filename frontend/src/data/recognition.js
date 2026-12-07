export const recognition = [
  {
    id: 'samurai_greg_phaser_resume_game',
    publication: 'Phaser News',
    title: 'Samurai Greg: The Interactive Résumé Built with Phaser 4 and Laravel',
    publishedOn: '2026-07-17',
    description: 'A feature on the side-scrolling game that turns Gregory Rzeczko’s career milestones into playable levels and collectible résumé entries.',
    image: {
      src: '/press-samurai-greg-gameplay.webp',
      alt: 'Samurai Greg gameplay with pixel-art platforms and collectible résumé entries',
      width: 960,
      height: 643,
    },
    url: 'https://www.phaser.io/news/2026/07/samurai-greg-phaser-resume-game',
  },
];

export const recognitionByDate = [...recognition].sort((a, b) =>
  (b.publishedOn ?? '').localeCompare(a.publishedOn ?? '')
);

const publicationDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
export const formatPublicationDate = date => publicationDate.format(new Date(date));
