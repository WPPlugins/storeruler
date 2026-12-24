/* The "Order tracking" block in the editor: a preview only; the page renders the form on the server. */
((blocks, element, blockEditor, components) => {
  'use strict';
  if (!blocks || !element || !blockEditor || !components) return;
  const el = element.createElement, labels = window.StoreSuitTrackingBlock || {};
  blocks.registerBlockType('storesuit/order-tracking', {
    apiVersion: 3,
    title: labels.title || 'Order tracking',
    description: labels.description || '',
    icon: 'location-alt',
    category: 'widgets',
    keywords: Array.isArray(labels.keywords) ? labels.keywords : ['order', 'tracking', 'track', 'shipment', 'delivery'],
    attributes: { showTitle: { type: 'boolean', default: true } },
    supports: { html: false },
    edit: props => {
      const show = props.attributes.showTitle !== false;
      const blockProps = blockEditor.useBlockProps({ className: 'ss-tracking-block-preview' });
      return el(element.Fragment, null,
        el(blockEditor.InspectorControls, null,
          el(components.PanelBody, { title: labels.settings || 'Settings' },
            el(components.ToggleControl, { label: labels.show || 'Show the heading', checked: show, onChange: value => props.setAttributes({ showTitle: !!value }) }))),
        el('div', blockProps,
          show ? el('strong', null, labels.heading || 'Where is my order?') : null,
          el('p', null, labels.description || '')));
    },
    save: () => null
  });
})(window.wp && window.wp.blocks, window.wp && window.wp.element, window.wp && window.wp.blockEditor, window.wp && window.wp.components);
