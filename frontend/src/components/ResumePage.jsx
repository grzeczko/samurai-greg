import { trackProject } from '../analytics/portfolio.js';
import {
  Globe2, MapPin, MessageSquareCode, SquareCode, UsersRound,
} from 'lucide-react';
import { resumeData, resumeLinks } from '../data/resumeData.js';
import { GAME_HEADER_COPY, PROFESSIONAL_TITLE } from './gameHeaderCopy.js';
import ResumeDownloadButtons from './ResumeDownloadButtons.jsx';
import './resume-folio.css';

const inlineLinks = [
  { text: 'Rzeczko.com', href: resumeLinks.interactiveResume },
  { text: 'www.musicbattlex.com', href: 'https://www.musicbattlex.com' },
  { text: 'www.themusichutch.com', href: 'https://www.themusichutch.com' },
  { text: 'MusicBattleX.com', href: resumeLinks.musicBattleX },
  { text: 'TheMusicHutch.com', href: resumeLinks.theMusicHutch },
  { text: 'github.com/grzeczko', href: resumeLinks.github },
  { text: 'stackoverflow.com/users/2872366/gregory-r', href: resumeLinks.stackOverflow },
  { text: 'www.deloitte.com', href: 'https://www.deloitte.com' },
  { text: 'www.msg.com', href: 'https://www.msg.com' },
  { text: 'www.westelm.com', href: 'https://www.westelm.com' },
  { text: 'www.ddbhealth.com', href: 'https://www.ddbhealth.com' },
  { text: 'www.high5games.com', href: 'https://www.high5games.com' },
].sort((a, b) => b.text.length - a.text.length);

function InlineLinkedText({ text }) {
  const parts = [];
  let cursor = 0;

  while (cursor < text.length) {
    let nextMatch = null;

    inlineLinks.forEach((link) => {
      const index = text.indexOf(link.text, cursor);

      if (index === -1) {
        return;
      }

      if (!nextMatch || index < nextMatch.index || (index === nextMatch.index && link.text.length > nextMatch.link.text.length)) {
        nextMatch = { index, link };
      }
    });

    if (!nextMatch) {
      parts.push(text.slice(cursor));
      break;
    }

    if (nextMatch.index > cursor) {
      parts.push(text.slice(cursor, nextMatch.index));
    }

    parts.push(
      <a
        key={`${nextMatch.link.text}-${nextMatch.index}`}
        href={nextMatch.link.href}
        target="_blank"
        rel="noreferrer"
        className="folio-link"
        onClick={() => trackProject(nextMatch.link.href, 'resume_page')}
      >
        {nextMatch.link.text}
      </a>
    );
    cursor = nextMatch.index + nextMatch.link.text.length;
  }

  return parts;
}

const professionalProfiles = {
  [resumeLinks.interactiveResume]: { label: 'Rzeczko.com', Icon: Globe2 },
  [resumeLinks.linkedIn]: { label: 'LinkedIn', Icon: UsersRound },
  [resumeLinks.github]: { label: 'GitHub', Icon: SquareCode },
  [resumeLinks.stackOverflow]: { label: 'Stack Overflow', Icon: MessageSquareCode },
};

function ProfessionalLinks() {
  return (
    <ul className="folio-profiles" role="list" aria-label="Location and professional profiles">
      {resumeData.contactRows.flat().map(({ href, text }) => {
        const profile = professionalProfiles[href];
        const Icon = profile?.Icon ?? (href ? Globe2 : MapPin);
        return (
          <li key={href ?? text}>
            {href ? (
              <a className="folio-link" href={href} target="_blank" rel="noreferrer">
                <Icon size={15} aria-hidden="true" /> {profile?.label ?? text}
              </a>
            ) : <span><Icon size={15} aria-hidden="true" /> {text}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Hero() {
  return (
    <header className="folio-hero">
      <div className="folio-identity">
        <p className="folio-eyebrow">The Golden Résumé</p>
        <h1>{resumeData.name}</h1>
        <p className="folio-professional-title">{PROFESSIONAL_TITLE}</p>
        <p className="folio-tagline">{GAME_HEADER_COPY.tagline}</p>
      </div>
      <div className="resume-no-print" role="group" aria-label="Résumé downloads and sharing">
        <ResumeDownloadButtons variant="resume" showShare />
      </div>
      <ProfessionalLinks />
    </header>
  );
}

function Section({ id, title, children }) {
  return (
    <section className="folio-section" id={id} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{title}</h2>
      {children}
    </section>
  );
}

function BulletList({ items }) {
  return (
    <ul className="folio-bullets">
      {items.map(item => <li key={item}><InlineLinkedText text={item} /></li>)}
    </ul>
  );
}

function TechnicalExpertise() {
  return (
    <div className="folio-technologies">
      {resumeData.coreTechnologies.map(({ label, technologies }) => (
        <div className="folio-technology" key={label}>
          <h3>{label}</h3>
          <ul className="folio-tags" role="list">
            {technologies.map(technology => <li key={technology}>{technology}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ExperienceEntry({ entry }) {
  return (
    <article className="folio-job">
      <header className="folio-job-heading">
        <div className="folio-job-identity">
          <h3>{entry.company}</h3>
          <p className="folio-job-title">{entry.title}</p>
          <p className="folio-job-site"><InlineLinkedText text={entry.website} /></p>
        </div>
        <div className="folio-job-meta">
          <p className="folio-job-dates">{entry.dates}</p>
          <p>{entry.location}</p>
        </div>
      </header>
      <BulletList items={entry.bullets} />
    </article>
  );
}

function EducationEntry({ institution, program, dates, detail }) {
  return (
    <div className="folio-education">
      <h3>{institution}</h3>
      <p>{program}</p>
      <p className="folio-education-dates">{dates}</p>
      {detail && <p className="folio-education-detail">{detail}</p>}
    </div>
  );
}

export default function ResumePage() {
  return (
    <main className="golden-folio">
      <article className="folio-paper">
        <Hero />

        <Section id="summary" title="Professional Summary">
          <p className="folio-summary">{resumeData.summary}</p>
        </Section>

        <Section id="expertise" title="Technical Expertise">
          <TechnicalExpertise />
        </Section>

        <Section id="experience" title="Professional Experience">
          {resumeData.professionalExperience.map(entry => <ExperienceEntry key={entry.company} entry={entry} />)}
        </Section>

        <Section id="earlier-experience" title="Earlier Experience">
          {resumeData.earlierExperience.map(entry => <ExperienceEntry key={entry.company} entry={entry} />)}
        </Section>

        <Section id="additional-roles" title="Additional Roles (Selected)">
          {resumeData.additionalRoles.map(role => (
            <div className="folio-additional" key={role.title ?? role.text}>
              {role.title && <h3>{role.title}</h3>}
              {role.bullets && <BulletList items={role.bullets} />}
              {role.text && <p><InlineLinkedText text={role.text} /></p>}
            </div>
          ))}
        </Section>

        <Section id="education" title="Education">
          {resumeData.education.map(item => <EducationEntry key={item.institution} {...item} />)}
        </Section>

        <Section id="achievements" title="Selected Achievements">
          <BulletList items={resumeData.selectedAchievements} />
        </Section>

        <p className="folio-references">{resumeData.references}</p>
      </article>
    </main>
  );
}
