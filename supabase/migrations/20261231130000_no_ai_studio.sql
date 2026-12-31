-- The AI Studio choice was taken out of Make a module (2.26.0). An empty link hides it in older open pages too.
update private.maker_settings set studio = '' where studio <> '';
