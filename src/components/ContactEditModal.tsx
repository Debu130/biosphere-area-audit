import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ContactPatch } from '../pipeline/contactEnricher';
import type { AuditLead, OwnershipType } from '../types/audit';

interface ContactEditModalProps {
  lead: AuditLead | null;
  onSave: (leadId: string, patch: ContactPatch) => void;
  onClose: () => void;
}

interface InnerFormProps {
  lead: AuditLead;
  onSave: (leadId: string, patch: ContactPatch) => void;
  onClose: () => void;
}

function ContactEditForm({ lead, onSave, onClose }: InnerFormProps) {
  const [phone, setPhone] = useState(lead.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(lead.socials.whatsapp ?? '');
  const [email, setEmail] = useState(lead.email ?? '');
  const [website, setWebsite] = useState(lead.website ?? '');
  const [instagram, setInstagram] = useState(lead.socials.instagram ?? '');
  const [facebook, setFacebook] = useState(lead.socials.facebook ?? '');
  const [openingHours, setOpeningHours] = useState(lead.openingHours ?? '');
  const [ownerName, setOwnerName] = useState(lead.ownerName ?? '');
  const [ownershipType, setOwnershipType] = useState<OwnershipType>(
    lead.ownership?.type ?? 'independent'
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-edit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        className="modal-card"
        style={{ maxWidth: 540 }}
        onSubmit={(e) => {
          e.preventDefault();
          onSave(lead.id, {
            phone,
            whatsapp,
            email,
            website,
            instagram,
            facebook,
            openingHours,
            ownerName,
            ownershipType,
          });
          onClose();
        }}
      >
        <div className="modal-header">
          <div>
            <h3 id="contact-edit-title">Edit Contact &amp; Ownership</h3>
            <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>{lead.name}</div>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}
        >
          <div className="control-field" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="edit-ownership" className="control-label">
              Ownership Status (Manual Override)
            </label>
            <select
              id="edit-ownership"
              className="select-input"
              value={ownershipType}
              onChange={(e) => setOwnershipType(e.target.value as OwnershipType)}
            >
              <option value="independent">Independent Local SMB</option>
              <option value="authorized_dealer">Local Dealer (Brand Partner)</option>
              <option value="franchise_chain">Likely Franchise / Chain</option>
            </select>
          </div>

          <div className="control-field">
            <label htmlFor="edit-phone" className="control-label">
              Phone Number
            </label>
            <input
              id="edit-phone"
              type="tel"
              className="text-input mono"
              placeholder="+91 98300 00000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          <div className="control-field">
            <label htmlFor="edit-whatsapp" className="control-label">
              WhatsApp Number
            </label>
            <input
              id="edit-whatsapp"
              type="tel"
              className="text-input mono"
              placeholder="Same as mobile if blank"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
            />
          </div>

          <div className="control-field">
            <label htmlFor="edit-email" className="control-label">
              Email
            </label>
            <input
              id="edit-email"
              type="email"
              className="text-input"
              placeholder="owner@shop.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="control-field">
            <label htmlFor="edit-website" className="control-label">
              Website
            </label>
            <input
              id="edit-website"
              type="text"
              className="text-input"
              placeholder="https://..."
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className="control-field">
            <label htmlFor="edit-instagram" className="control-label">
              Instagram
            </label>
            <input
              id="edit-instagram"
              type="text"
              className="text-input"
              placeholder="@handle or URL"
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
            />
          </div>

          <div className="control-field">
            <label htmlFor="edit-facebook" className="control-label">
              Facebook
            </label>
            <input
              id="edit-facebook"
              type="text"
              className="text-input"
              placeholder="https://facebook.com/..."
              value={facebook}
              onChange={(e) => setFacebook(e.target.value)}
            />
          </div>

          <div className="control-field">
            <label htmlFor="edit-hours" className="control-label">
              Opening Hours
            </label>
            <input
              id="edit-hours"
              type="text"
              className="text-input"
              placeholder="09:00-21:00"
              value={openingHours}
              onChange={(e) => setOpeningHours(e.target.value)}
            />
          </div>

          <div className="control-field">
            <label htmlFor="edit-owner" className="control-label">
              Owner / Contact Person
            </label>
            <input
              id="edit-owner"
              type="text"
              className="text-input"
              placeholder="e.g., Mr. Roy"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
            />
          </div>
        </div>

        <p className="modal-note">
          Saving updates ownership status (locked across re-runs), clickable <strong>Call</strong>,{' '}
          <strong>WhatsApp</strong>, and <strong>Email</strong> buttons, Master PDF report, and
          JSON/CSV backups immediately in <code>localStorage</code>.
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-tonal" onClick={onClose}>
            Cancel
          </button>
          <button id="btn-save-contact" type="submit" className="btn btn-primary">
            Save contact
          </button>
        </div>
      </form>
    </div>
  );
}

export function ContactEditModal({ lead, onSave, onClose }: ContactEditModalProps) {
  if (!lead) return null;
  return <ContactEditForm key={lead.id} lead={lead} onSave={onSave} onClose={onClose} />;
}
