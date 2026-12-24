<?php

namespace StoreSuit;

defined( 'ABSPATH' ) || exit;
/**
 * StoreSuit on the phone's home screen: a web app manifest on the StoreSuit pages, so the browser offers to add them as
 * an app that opens on Today in its own window, with shortcuts to a new sale and the order desk. Nothing is cached and
 * nothing works offline: it is the same signed-in admin, one tap away.
 */
final class AppInstall {
    private const THEME = '#173249';

    private const BACKGROUND = '#fbfaf7';

    private const ICONS = array(array('app-icon-192.png', '192x192', 'any'), array('app-icon-512.png', '512x512', 'any'), array('app-icon-maskable-512.png', '512x512', 'maskable'));

    public static function hooks() : void {
        add_action( 'admin_head', array(__CLASS__, 'head') );
        // A web app manifest is public by nature, like a favicon: the browser may fetch it without the sign-in cookie, so the
        // signed-out route answers too. It is read-only and holds only the shop's name, its icons and the admin's address
        // (the admin itself still asks for a sign-in); nothing is changed and no nonce or capability is involved.
        add_action( 'wp_ajax_storesuit_manifest', array(__CLASS__, 'manifest') );
        add_action( 'wp_ajax_nopriv_storesuit_manifest', array(__CLASS__, 'manifest') );
    }

    private static function storesuit_page() : bool {
        // phpcs:disable WordPress.Security.NonceVerification.Recommended -- Only tells whether the admin page being shown is StoreRuler's; nothing is changed.
        $page = ( isset( $_GET['page'] ) && is_string( $_GET['page'] ) ? sanitize_key( wp_unslash( $_GET['page'] ) ) : '' );
        // phpcs:enable WordPress.Security.NonceVerification.Recommended
        $ours = $page === 'storesuit' || str_starts_with( $page, 'storesuit-' );
        return $ours;
    }

    public static function head() : void {
        if ( !self::storesuit_page() || !current_user_can( 'storesuit_orders' ) ) {
            return;
        }
        // The address carries a digest of the manifest's content, so the browser may keep it (manifest()) instead of asking
        // WordPress again on every page, and still never uses an old one: another name, language or version is another address.
        $version = substr( md5( (string) wp_json_encode( self::data(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) ), 0, 12 );
        printf( '<link rel="manifest" href="%s" crossorigin="use-credentials">' . "\n", esc_url( admin_url( 'admin-ajax.php?action=storesuit_manifest&v=' . $version ) ) );
        printf( '<meta name="theme-color" content="%s">' . "\n", esc_attr( self::THEME ) );
        printf( '<link rel="apple-touch-icon" href="%s">' . "\n", esc_url( plugins_url( 'assets/app-icon-192.png', STORESUIT_FILE ) ) );
        printf( '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="%s">' . "\n", esc_attr( self::short_name() ) );
    }

    private static function shop() : string {
        return trim( wp_specialchars_decode( (string) get_bloginfo( 'name' ), ENT_QUOTES ) );
    }

    private static function name() : string {
        return ( self::shop() !== '' ? self::shop() . ' · StoreRuler' : 'StoreRuler' );
    }

    private static function short_name() : string {
        return ( self::shop() !== '' && mb_strlen( self::shop() ) <= 12 ? self::shop() : 'StoreRuler' );
    }

    public static function data() : array {
        $icons = array_map( static fn( $icon ) => array(
            'src'     => plugins_url( 'assets/' . $icon[0], STORESUIT_FILE ),
            'sizes'   => $icon[1],
            'type'    => 'image/png',
            'purpose' => $icon[2],
        ), self::ICONS );
        // A new sale by hand is the paid build's; the order desk is in both.
        $shortcuts = array();
        $shortcuts[] = array(
            'name' => I18n::t( 'Order desk' ),
            'url'  => admin_url( 'admin.php?page=storesuit-orders' ),
        );
        return array(
            'id'               => admin_url( 'admin.php?page=storesuit' ),
            'name'             => self::name(),
            'short_name'       => self::short_name(),
            'description'      => I18n::t( 'Sales, orders, stock and money of your store in one place.' ),
            'start_url'        => admin_url( 'admin.php?page=storesuit' ),
            'scope'            => admin_url(),
            'display'          => 'standalone',
            'background_color' => self::BACKGROUND,
            'theme_color'      => self::THEME,
            'lang'             => str_replace( '_', '-', get_user_locale() ),
            'dir'              => ( is_rtl() ? 'rtl' : 'ltr' ),
            'icons'            => $icons,
            'shortcuts'        => $shortcuts,
        );
    }

    public static function manifest() : void {
        // A versioned address (head()) may be kept by this browser only; the plain address is never kept, as before.
        // phpcs:disable WordPress.Security.NonceVerification.Recommended -- Only chooses the caching header of this public, read-only document.
        if ( isset( $_GET['v'] ) ) {
            header_remove( 'Expires' );
            header_remove( 'Pragma' );
            header( 'Cache-Control: private, max-age=31536000' );
        } else {
            nocache_headers();
        }
        // phpcs:enable WordPress.Security.NonceVerification.Recommended
        header( 'Content-Type: application/manifest+json; charset=utf-8' );
        header( 'X-Content-Type-Options: nosniff' );
        echo wp_json_encode( self::data(), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
        // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON document.
        exit;
    }

}
