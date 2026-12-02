export interface IncidentVisual {
  src: string;
  alt: string;
  caption: string;
}

/**
 * Maps any workplace incident (by narrative keywords and precursor category)
 * to a real workplace safety photograph sourced from Wikimedia Commons.
 */
export function getIncidentVisual(
  category?: string,
  narrative?: string
): IncidentVisual {
  const text = `${category || ''} ${narrative || ''}`.toLowerCase();

  if (
    text.includes('fall from height') ||
    text.includes('roof') ||
    text.includes('skylight') ||
    text.includes('scaffold') ||
    text.includes('ladder') ||
    text.includes('elevated') && text.includes('fall')
  ) {
    return {
      src: '/images/incidents/fall_height.jpg',
      alt: 'Elevated work and scaffolding fall hazard',
      caption: 'Work at Height / Fall Hazard',
    };
  }

  if (
    text.includes('electrical') ||
    text.includes('switchgear') ||
    text.includes('arc flash') ||
    text.includes('volt') ||
    text.includes('busbar') ||
    text.includes('electrocution')
  ) {
    return {
      src: '/images/incidents/electrical.jpg',
      alt: 'Industrial electrical switchgear panel',
      caption: 'Electrical / Arc-Flash Hazard',
    };
  }

  if (
    text.includes('forklift') ||
    text.includes('heavy equipment') ||
    text.includes('vehicle') ||
    text.includes('truck') ||
    text.includes('loader')
  ) {
    return {
      src: '/images/incidents/forklift.jpg',
      alt: 'Warehouse forklift heavy equipment operation',
      caption: 'Mobile / Heavy Equipment',
    };
  }

  if (
    text.includes('crane') ||
    text.includes('rigging') ||
    text.includes('beam') ||
    text.includes('hoist') ||
    text.includes('struck-by')
  ) {
    return {
      src: '/images/incidents/crane_beam.jpg',
      alt: 'Overhead crane and steel rigging operation',
      caption: 'Crane / Struck-By Load Hazard',
    };
  }

  if (
    text.includes('steam') ||
    text.includes('pipe') ||
    text.includes('chemical') ||
    text.includes('hazardous energy') ||
    text.includes('burn') ||
    text.includes('explosion')
  ) {
    return {
      src: '/images/incidents/steam_pipe.jpg',
      alt: 'Pressurized industrial piping and steam valve',
      caption: 'Hazardous Energy / Pressurized System',
    };
  }

  if (text.includes('conveyor')) {
    return {
      src: '/images/incidents/conveyor.jpg',
      alt: 'Industrial factory conveyor machinery',
      caption: 'Conveyor / Moving Machinery',
    };
  }

  if (
    text.includes('press') ||
    text.includes('caught-in') ||
    text.includes('machinery') ||
    text.includes('pinch') ||
    text.includes('amputation')
  ) {
    return {
      src: '/images/incidents/press.jpg',
      alt: 'Industrial manufacturing press and machinery',
      caption: 'Machine Guarding / Caught-In Hazard',
    };
  }

  if (
    text.includes('non-sif') ||
    text.includes('office') ||
    text.includes('mat') ||
    text.includes('box') ||
    text.includes('lifting') ||
    text.includes('wasp')
  ) {
    return {
      src: '/images/incidents/office_safety.jpg',
      alt: 'General workplace and stockroom handling',
      caption: 'General Workplace / Low-Energy Event',
    };
  }

  return {
    src: '/images/incidents/safety_banner.jpg',
    alt: 'Industrial workplace safety inspection',
    caption: 'Workplace Safety Inspection',
  };
}
