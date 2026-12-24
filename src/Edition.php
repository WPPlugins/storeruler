<?php
namespace StoreSuit;
defined( 'ABSPATH' ) || exit;

/**
 * Which parts this package carries (owner, 4 Nov 2026). The plugin for sale ships without the marketplaces, the theme and the
 * carrier integrations; the store that tries them first keeps all three, from the same code and version. The parts are removed
 * from the sale package, not switched off, so what counts is whether the files are there. Code outside a part asks here before
 * it touches one: a marker file that may go means the rest of that part went with it.
 */
final class Edition {
    public const MARKETPLACES = 'src/MarketplaceV2/Runtime.php';
    public const THEME = 'src/StorefrontDesign.php';
    public const CARRIERS = 'src/OfficialShipping.php';

    private static $has = array();

    public static function has( string $part ): bool {
        return self::$has[ $part ] ?? ( self::$has[ $part ] = is_file( dirname( __DIR__ ) . '/' . $part ) );
    }

    public static function full(): bool {
        return self::has( self::MARKETPLACES ) && self::has( self::THEME ) && self::has( self::CARRIERS );
    }
}
